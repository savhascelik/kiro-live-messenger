import {
  CHAT_RATE,
  CONTACT_REQUEST_RATE,
  CooldownMap,
  MAX_CONNECTIONS_PER_IDENTITY,
  NUDGE_COOLDOWN_MS,
  SEARCH_RATE,
  TokenBucket,
  sanitizePersonalMessage,
} from '@kiro-live-messenger/protocol';
import type { ClientFrame, HelloErrorCode } from '@kiro-live-messenger/protocol';
import { randomInt } from 'node:crypto';
import { verifyKeyHello } from '../auth';
import type { Logger } from '../log';
import type { Store, UserRecord } from '../store/types';
import type { Conn, Hello } from '../ws/connection';
import * as contacts from './contacts';
import { directMessage } from './direct';
import { lobbyJoin, lobbyLeave, lobbySay } from './lobby';
import { nudge } from './nudge';
import { broadcastPresence, presenceView, sendContacts } from './presence';
import type { HubContext, OnlineUser } from './state';

const GUEST_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

export interface HubDeps {
  store: Store;
  logger: Logger;
  now?: () => number;
}

export class Hub {
  private readonly ctx: HubContext;
  private readonly owner = new Map<Conn, OnlineUser>();

  constructor(deps: HubDeps) {
    const now = deps.now ?? Date.now;
    this.ctx = {
      store: deps.store,
      now,
      logger: deps.logger,
      users: new Map(),
      backlog: [],
      nudgeCooldown: new CooldownMap(NUDGE_COOLDOWN_MS, now),
    };
  }

  connectionCount(): number {
    return this.owner.size;
  }

  hello(conn: Conn, frame: Hello, nonce: string): boolean {
    const result = frame.auth.kind === 'guest' ? this.guestRecord() : this.keyRecord(frame, nonce);
    if (typeof result === 'string') return this.reject(conn, result);
    const [rec, guest] = result;
    const pm = sanitizePersonalMessage(frame.pm);
    let user = this.ctx.users.get(rec.handle);
    if (user && user.connections.size >= MAX_CONNECTIONS_PER_IDENTITY) return this.reject(conn, 'too_many_connections');
    if (!guest) {
      this.ctx.store.update(rec.handle, (r) => {
        r.searchable = frame.prefs.searchable;
        r.allowNudges = frame.prefs.allowNudges;
      });
    } else rec.allowNudges = frame.prefs.allowNudges;
    const now = this.ctx.now;
    user ??= {
      handle: rec.handle, guest, rec, connections: new Set(), lobbyConns: new Set(), status: frame.status, pm: '',
      chat: new TokenBucket(CHAT_RATE, now), search: new TokenBucket(SEARCH_RATE, now), contact: new TokenBucket(CONTACT_REQUEST_RATE, now),
    };
    user.status = frame.status;
    user.pm = pm.ok ? pm.text : '';
    user.connections.add(conn);
    this.ctx.users.set(rec.handle, user);
    this.owner.set(conn, user);
    this.ctx.logger.log('info', 'hello_ok', { guest });
    conn.send({
      t: 'welcome', handle: rec.handle, guest, serverTime: now(),
      contacts: rec.contacts.map((h) => presenceView(this.ctx, h)), requestsIn: rec.requestsIn, blocked: rec.blocked,
    });
    broadcastPresence(this.ctx, user);
    return true;
  }

  handle(conn: Conn, frame: ClientFrame): void {
    const u = this.owner.get(conn);
    if (!u) return;
    const ctx = this.ctx;
    switch (frame.t) {
      case 'status': {
        const pm = sanitizePersonalMessage(frame.pm);
        u.status = frame.status;
        u.pm = pm.ok ? pm.text : '';
        return broadcastPresence(ctx, u);
      }
      case 'prefs':
        applyPrefs(ctx, u, frame.searchable, frame.allowNudges);
        return broadcastPresence(ctx, u);
      case 'lobby_join': return lobbyJoin(ctx, u, conn);
      case 'lobby_leave': return lobbyLeave(ctx, u, conn);
      case 'lobby_say': return lobbySay(ctx, u, conn, frame.id, frame.text);
      case 'dm': return directMessage(ctx, u, conn, frame.id, frame.to, frame.text);
      case 'nudge': return nudge(ctx, u, conn, frame.id, frame.to);
      case 'search': return contacts.search(ctx, u, conn, frame.id, frame.query);
      case 'contact_add': return contacts.contactAdd(ctx, u, conn, frame.id, frame.handle);
      case 'contact_respond': return contacts.contactRespond(ctx, u, conn, frame.handle, frame.accept);
      case 'contact_remove': return contacts.contactRemove(ctx, u, frame.handle);
      case 'block': return contacts.block(ctx, u, conn, frame.handle);
      case 'unblock': return contacts.unblock(ctx, u, frame.handle);
      default: return;
    }
  }

  close(conn: Conn): void {
    const u = this.owner.get(conn);
    if (!u) return;
    this.owner.delete(conn);
    lobbyLeave(this.ctx, u, conn, true);
    u.connections.delete(conn);
    if (u.connections.size > 0) return;
    this.ctx.users.delete(u.handle);
    const offline = presenceView(this.ctx, u.handle);
    for (const h of u.rec.contacts) {
      const other = this.ctx.users.get(h);
      if (other?.rec.contacts.includes(u.handle)) for (const c of other.connections) c.send({ t: 'presence', user: offline });
    }
    sendContacts(this.ctx, u.handle);
  }

  private reject(conn: Conn, code: HelloErrorCode): false {
    this.ctx.logger.log('info', 'hello_error', { code });
    conn.send({ t: 'hello_error', code });
    conn.close(4000);
    return false;
  }

  private guestRecord(): [UserRecord, boolean] {
    let handle = '';
    do {
      handle = 'guest_' + Array.from({ length: 4 }, () => GUEST_CHARS[randomInt(GUEST_CHARS.length)]).join('');
    } while (this.ctx.users.has(handle));
    const rec: UserRecord = {
      handle, publicKey: '', createdAt: this.ctx.now(), searchable: false, allowNudges: false,
      contacts: [], requestsIn: [], blocked: [],
    };
    return [rec, true];
  }

  private keyRecord(frame: Hello, nonce: string): [UserRecord, boolean] | HelloErrorCode {
    const failure = verifyKeyHello(frame, nonce);
    if (failure) return failure;
    if (frame.auth.kind !== 'key') return 'handle_invalid';
    const { handle, publicKey } = frame.auth;
    const byKey = this.ctx.store.byKey(publicKey);
    if (byKey && byKey.handle !== handle) return 'key_has_other_handle';
    const byHandle = this.ctx.store.byHandle(handle);
    if (byHandle) return byHandle.publicKey === publicKey ? [byHandle, false] : 'handle_taken';
    const rec: UserRecord = {
      handle, publicKey, createdAt: this.ctx.now(), searchable: frame.prefs.searchable, allowNudges: frame.prefs.allowNudges,
      contacts: [], requestsIn: [], blocked: [],
    };
    this.ctx.store.create(rec);
    return [rec, false];
  }
}

function applyPrefs(ctx: HubContext, u: OnlineUser, searchable: boolean, allowNudges: boolean): void {
  if (u.guest) u.rec.allowNudges = allowNudges;
  else ctx.store.update(u.handle, (r) => void ((r.searchable = searchable), (r.allowNudges = allowNudges)));
}
