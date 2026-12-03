import {
  CHAT_RATE,
  CONTACT_REQUEST_RATE,
  CooldownMap,
  FRAME_RATE,
  HEARTBEAT_MS,
  NUDGE_COOLDOWN_MS,
  SEARCH_RATE,
  TokenBucket,
  parseServerFrame,
  sanitizeChatText,
  sanitizePersonalMessage,
} from '@kiro-live-messenger/protocol';
import type { ClientFrame, ConnectionState, NoticeCode, PresenceStatus, ServerFrame } from '@kiro-live-messenger/protocol';
import type { WebIdentity } from './webIdentity';

export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}
export interface RelayDeps {
  createSocket(url: string): SocketLike;
  identity: WebIdentity;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  now(): number;
  location: { protocol: string; host: string };
}
export interface Presence {
  status: PresenceStatus;
  pm: string;
  searchable: boolean;
  allowNudges: boolean;
}
export type SendResult = { ok: true; id: string } | { ok: false; code: NoticeCode; retryAfterMs: number | null };
export interface WebRelayClient {
  connect(handle: string, presence: Presence): void;
  close(): void;
  setPresence(presence: Presence): void;
  dm(to: string, text: string): SendResult;
  nudge(to: string): SendResult;
  search(query: string): SendResult;
  contactAdd(handle: string): SendResult;
  send(frame: Extract<ClientFrame, { t: 'contact_respond' | 'contact_remove' | 'block' | 'unblock' }>): SendResult;
  onFrame(listener: (frame: ServerFrame) => void): void;
  onState(listener: (state: ConnectionState) => void): void;
}

const BACKOFF_START_MS = 2000;
const BACKOFF_MAX_MS = 30000;
const FATAL = ['handle_taken', 'handle_invalid', 'handle_reserved', 'key_has_other_handle', 'bad_signature', 'bad_version'];

/** Same-origin relay client for the browser showcase. Mirrors the relay limits for quick feedback. */
export function createWebRelayClient(deps: RelayDeps): WebRelayClient {
  const url = `${deps.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${deps.location.host}/ws`;
  const chat = new TokenBucket(CHAT_RATE, deps.now);
  const frames = new TokenBucket(FRAME_RATE, deps.now);
  const searches = new TokenBucket(SEARCH_RATE, deps.now);
  const requests = new TokenBucket(CONTACT_REQUEST_RATE, deps.now);
  const nudges = new CooldownMap(NUDGE_COOLDOWN_MS, deps.now);
  const frameListeners: ((f: ServerFrame) => void)[] = [];
  const stateListeners: ((s: ConnectionState) => void)[] = [];
  let socket: SocketLike | null = null;
  let welcomed = false;
  let wanted: { handle: string } | null = null;
  let presence: Presence = { status: 'online', pm: '', searchable: false, allowNudges: false };
  let backoff = BACKOFF_START_MS;
  let retryTimer: unknown = null;
  let pingTimer: unknown = null;
  let seq = 0;

  const setState = (s: ConnectionState): void => stateListeners.forEach((l) => l(s));
  const newId = (): string => `w${deps.now().toString(36)}${(seq++).toString(36)}`;
  const fail = (code: NoticeCode, retryAfterMs: number | null = null): SendResult => ({ ok: false, code, retryAfterMs });
  const raw = (frame: ClientFrame): boolean => {
    if (!socket || !welcomed || !frames.take().ok) return false;
    socket.send(JSON.stringify(frame));
    return true;
  };
  const request = (bucket: TokenBucket | null, build: (id: string) => ClientFrame): SendResult => {
    if (!socket || !welcomed) return fail('connection_lost');
    const taken = bucket?.take() ?? { ok: true as const };
    if (!taken.ok) return fail('rate_limited', taken.retryAfterMs);
    const id = newId();
    return raw(build(id)) ? { ok: true, id } : fail('rate_limited', 500);
  };
  const timer = (kind: 'ping' | 'retry', fn: (() => void) | null, ms = 0): void => {
    const cur = kind === 'ping' ? pingTimer : retryTimer;
    if (cur !== null) deps.clearTimeout(cur);
    const next = fn ? deps.setTimeout(fn, ms) : null;
    if (kind === 'ping') pingTimer = next;
    else retryTimer = next;
  };
  const ping = (): void => timer('ping', () => (raw({ t: 'ping' }), ping()), HEARTBEAT_MS);
  const hello = async (ws: SocketLike, nonce: string, handle: string): Promise<void> => {
    try {
      const { publicKey, signature } = await deps.identity.sign(nonce, handle);
      if (socket !== ws) return;
      const prefs = { searchable: presence.searchable, allowNudges: presence.allowNudges };
      const frame: ClientFrame = { t: 'hello', v: 1, client: 'web', status: presence.status, pm: presence.pm, prefs, auth: { kind: 'key', handle, publicKey, signature } };
      ws.send(JSON.stringify(frame));
    } catch {
      ws.close();
    }
  };
  const open = (): void => {
    if (!wanted) return;
    const handle = wanted.handle;
    retryTimer = null;
    setState(backoff > BACKOFF_START_MS ? 'reconnecting' : 'connecting');
    const ws = deps.createSocket(url);
    socket = ws;
    ws.onmessage = (event) => {
      if (socket !== ws || typeof event.data !== 'string') return;
      const frame = parseServerFrame(event.data);
      if (!frame) return;
      if (frame.t === 'challenge') return void hello(ws, frame.nonce, handle);
      if (frame.t === 'welcome') {
        welcomed = true;
        backoff = BACKOFF_START_MS;
        deps.identity.setHandle(frame.handle);
        setState('connected');
        ping();
      }
      if (frame.t === 'hello_error' && FATAL.includes(frame.code)) wanted = null;
      frameListeners.forEach((l) => l(frame));
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      welcomed = false;
      timer('ping', null);
      if (!wanted) return setState('disabled');
      setState('reconnecting');
      timer('retry', open, backoff);
      backoff = Math.min(backoff * 2, BACKOFF_MAX_MS);
    };
    ws.onerror = () => undefined;
  };

  return {
    connect(handle, next) {
      presence = next;
      if (wanted?.handle === handle && socket) return;
      wanted = { handle };
      backoff = BACKOFF_START_MS;
      const ws = socket;
      socket = null;
      ws?.close();
      open();
    },
    close() {
      wanted = null;
      timer('retry', null);
      timer('ping', null);
      const ws = socket;
      socket = null;
      welcomed = false;
      ws?.close();
      setState('disabled');
    },
    setPresence(next) {
      const pm = sanitizePersonalMessage(next.pm);
      presence = { ...next, pm: pm.ok ? pm.text : '' };
      raw({ t: 'status', status: presence.status, pm: presence.pm });
      raw({ t: 'prefs', searchable: presence.searchable, allowNudges: presence.allowNudges });
    },
    dm(to, text) {
      const clean = sanitizeChatText(text);
      if (!clean.ok) return fail(clean.reason);
      return request(chat, (id) => ({ t: 'dm', id, to, text: clean.text }));
    },
    nudge(to) {
      if (!socket || !welcomed) return fail('connection_lost');
      const hit = nudges.hit(to);
      if (!hit.ok) return fail('cooldown', hit.retryAfterMs);
      return request(null, (id) => ({ t: 'nudge', id, to }));
    },
    search: (query) => request(searches, (id) => ({ t: 'search', id, query })),
    contactAdd: (handle) => request(requests, (id) => ({ t: 'contact_add', id, handle })),
    send: (frame) => (raw(frame) ? { ok: true, id: '' } : fail('connection_lost')),
    onFrame: (l) => void frameListeners.push(l),
    onState: (l) => void stateListeners.push(l),
  };
}
