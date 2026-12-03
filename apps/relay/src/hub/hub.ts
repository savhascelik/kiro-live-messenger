import {
  CHAT_RATE,
  CONTACT_REQUEST_RATE,
  CONTACT_REQUEST_RESEND_MS,
  CooldownMap,
  MAX_CONNECTIONS_PER_IDENTITY,
  NUDGE_COOLDOWN_MS,
  SEARCH_RATE,
  TokenBucket,
  sanitizePersonalMessage,
} from '@kiro-live-messenger/protocol';
import type { ClientFrame, HelloErrorCode } from '@kiro-live-messenger/protocol';
import { verifyKeyHello } from '../auth';
import type { Logger } from '../log';
import type { Store, UserRecord } from '../store/types';
import type { Conn, Hello } from '../ws/connection';
import * as contacts from './contacts';
import { createDirectoryScheduler, sendDirectory } from './directory';
import type { DirectoryScheduler } from './directory';
import { directMessage } from './direct';
import { nudge } from './nudge';
import { broadcastPresence, presenceView } from './presence';
import type { HubContext, OnlineUser } from './state';

export interface HubDeps {
  store: Store;
  logger: Logger;
  now?: () => number;
  /** Minimum gap between directory broadcasts (default 1000 ms; 0 = immediate). */
  directoryEveryMs?: number;
}

/** Routes signed-in users' frames. Only contacts, 1:1 messages and nudges; there is no public room. */
export class Hub {
  private readonly ctx: HubContext;
  private readonly owner = new Map<Conn, OnlineUser>();
  private readonly directory: DirectoryScheduler;

  constructor(deps: HubDeps) {
    const now = deps.now ?? Date.now;
    this.ctx = {
      store: deps.store,
      now,
      logger: deps.logger,
      users: new Map(),
      nudgeCooldown: new CooldownMap(NUDGE_COOLDOWN_MS, now),
      declined: new CooldownMap(CONTACT_REQUEST_RESEND_MS, now),
    };
    this.directory = createDirectoryScheduler(this.ctx, deps.directoryEveryMs ?? 1000);
  }

  dispose(): void {
    this.directory.dispose();
  }

  connectionCount(): number {
    return this.owner.size;
  }

  hello(conn: Conn, frame: Hello, nonce: string): boolean {
    const rec = this.keyRecord(frame, nonce);
    if (typeof rec === 'string') return this.reject(conn, rec);
    const pm = sanitizePersonalMessage(frame.pm);
    let user = this.ctx.users.get(rec.handle);
    if (user && user.connections.size >= MAX_CONNECTIONS_PER_IDENTITY) return this.reject(conn, 'too_many_connections');
    this.ctx.store.update(rec.handle, (r) => {
      r.searchable = frame.prefs.searchable;
      r.allowNudges = frame.prefs.allowNudges;
    });
    const now = this.ctx.now;
    user ??= {
      handle: rec.handle, rec, connections: new Set(), status: frame.status, pm: '',
      chat: new TokenBucket(CHAT_RATE, now), search: new TokenBucket(SEARCH_RATE, now), contact: new TokenBucket(CONTACT_REQUEST_RATE, now),
    };
    user.status = frame.status;
    user.pm = pm.ok ? pm.text : '';
    user.connections.add(conn);
    this.ctx.users.set(rec.handle, user);
    this.owner.set(conn, user);
    this.ctx.logger.log('info', 'hello_ok', { web: frame.client === 'web' });
    conn.send({
      t: 'welcome', handle: rec.handle, serverTime: now(),
      contacts: rec.contacts.map((h) => presenceView(this.ctx, h)), requestsIn: rec.requestsIn, blocked: rec.blocked,
    });
    broadcastPresence(this.ctx, user);
    sendDirectory(this.ctx, rec.handle);
    this.directory.request();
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
        broadcastPresence(ctx, u);
        return this.directory.request();
      }
      case 'prefs':
        ctx.store.update(u.handle, (r) => void ((r.searchable = frame.searchable), (r.allowNudges = frame.allowNudges)));
        broadcastPresence(ctx, u);
        return this.directory.request();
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
    u.connections.delete(conn);
    if (u.connections.size > 0) return;
    this.ctx.users.delete(u.handle);
    const offline = presenceView(this.ctx, u.handle);
    for (const h of u.rec.contacts) {
      const other = this.ctx.users.get(h);
      if (other?.rec.contacts.includes(u.handle)) for (const c of other.connections) c.send({ t: 'presence', user: offline });
    }
    this.directory.request();
  }

  private reject(conn: Conn, code: HelloErrorCode): false {
    this.ctx.logger.log('info', 'hello_error', { code });
    conn.send({ t: 'hello_error', code });
    conn.close(4000);
    return false;
  }

  private keyRecord(frame: Hello, nonce: string): UserRecord | HelloErrorCode {
    const failure = verifyKeyHello(frame, nonce);
    if (failure) return failure;
    const { handle, publicKey } = frame.auth;
    const byKey = this.ctx.store.byKey(publicKey);
    if (byKey && byKey.handle !== handle) return 'key_has_other_handle';
    const byHandle = this.ctx.store.byHandle(handle);
    if (byHandle) return byHandle.publicKey === publicKey ? byHandle : 'handle_taken';
    const rec: UserRecord = {
      handle, publicKey, createdAt: this.ctx.now(), searchable: frame.prefs.searchable, allowNudges: frame.prefs.allowNudges,
      contacts: [], requestsIn: [], blocked: [],
    };
    this.ctx.store.create(rec);
    return rec;
  }
}
