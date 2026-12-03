import {
  CHAT_RATE,
  CooldownMap,
  FRAME_RATE,
  HEARTBEAT_MS,
  NUDGE_COOLDOWN_MS,
  TokenBucket,
  parseServerFrame,
  sanitizeChatText,
} from '@kiro-live-messenger/protocol';
import type { ClientFrame, ConnectionState, PresenceStatus, RelayErrorCode, ServerFrame } from '@kiro-live-messenger/protocol';

export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}
export interface LobbyDeps {
  createSocket(url: string): SocketLike;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  now(): number;
  location: { protocol: string; host: string };
}
export type SendResult = { ok: true } | { ok: false; code: RelayErrorCode; retryAfterMs: number | null };

export interface LobbyClient {
  connect(): void;
  close(): void;
  say(text: string): SendResult;
  nudge(to: string): SendResult;
  join(): void;
  leave(): void;
  setStatus(status: PresenceStatus): void;
  setAllowNudges(allow: boolean): void;
  block(handle: string): void;
  unblock(handle: string): void;
  onFrame(listener: (frame: ServerFrame) => void): void;
  onState(listener: (state: ConnectionState) => void): void;
}

const BACKOFF_START_MS = 2000;
const BACKOFF_MAX_MS = 30000;

export function createLobbyClient(deps: LobbyDeps): LobbyClient {
  const url = `${deps.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${deps.location.host}/ws`;
  const chat = new TokenBucket(CHAT_RATE, deps.now);
  const frames = new TokenBucket(FRAME_RATE, deps.now);
  const nudges = new CooldownMap(NUDGE_COOLDOWN_MS, deps.now);
  const frameListeners: ((f: ServerFrame) => void)[] = [];
  const stateListeners: ((s: ConnectionState) => void)[] = [];
  let socket: SocketLike | null = null;
  let welcomed = false;
  let wanted = false;
  let backoff = BACKOFF_START_MS;
  let retryTimer: unknown = null;
  let pingTimer: unknown = null;
  let seq = 0;
  let status: PresenceStatus = 'online';
  let allowNudges = false;

  const setState = (s: ConnectionState): void => stateListeners.forEach((l) => l(s));
  const newId = (): string => `w${deps.now().toString(36)}${(seq++).toString(36)}`;
  const raw = (frame: ClientFrame): boolean => {
    if (!socket || !welcomed || !frames.take().ok) return false;
    socket.send(JSON.stringify(frame));
    return true;
  };
  const stopPing = (): void => {
    if (pingTimer !== null) deps.clearTimeout(pingTimer);
    pingTimer = null;
  };
  const schedulePing = (): void => {
    stopPing();
    pingTimer = deps.setTimeout(() => {
      raw({ t: 'ping' });
      schedulePing();
    }, HEARTBEAT_MS);
  };

  const open = (): void => {
    retryTimer = null;
    setState(welcomed || backoff > BACKOFF_START_MS ? 'reconnecting' : 'connecting');
    const ws = deps.createSocket(url);
    socket = ws;
    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      const frame = parseServerFrame(event.data);
      if (!frame) return;
      if (frame.t === 'challenge') {
        ws.send(
          JSON.stringify({ t: 'hello', v: 1, client: 'web', auth: { kind: 'guest' }, status, pm: '', prefs: { searchable: false, allowNudges } }),
        );
        return;
      }
      if (frame.t === 'welcome') {
        welcomed = true;
        backoff = BACKOFF_START_MS;
        setState('connected');
        schedulePing();
      }
      frameListeners.forEach((l) => l(frame));
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      welcomed = false;
      stopPing();
      if (!wanted) return setState('disabled');
      setState('reconnecting');
      retryTimer = deps.setTimeout(open, backoff);
      backoff = Math.min(backoff * 2, BACKOFF_MAX_MS);
    };
    ws.onerror = () => undefined;
  };

  return {
    connect() {
      if (wanted) return;
      wanted = true;
      backoff = BACKOFF_START_MS;
      open();
    },
    close() {
      wanted = false;
      if (retryTimer !== null) deps.clearTimeout(retryTimer);
      retryTimer = null;
      stopPing();
      const ws = socket;
      socket = null;
      welcomed = false;
      ws?.close();
      setState('disabled');
    },
    say(text) {
      const clean = sanitizeChatText(text);
      if (!clean.ok) return { ok: false, code: clean.reason, retryAfterMs: null };
      if (!socket || !welcomed) return { ok: false, code: 'offline', retryAfterMs: null };
      const taken = chat.take();
      if (!taken.ok) return { ok: false, code: 'rate_limited', retryAfterMs: taken.retryAfterMs };
      return raw({ t: 'lobby_say', id: newId(), text: clean.text }) ? { ok: true } : { ok: false, code: 'rate_limited', retryAfterMs: 500 };
    },
    nudge(to) {
      if (!socket || !welcomed) return { ok: false, code: 'offline', retryAfterMs: null };
      const hit = nudges.hit(to);
      if (!hit.ok) return { ok: false, code: 'cooldown', retryAfterMs: hit.retryAfterMs };
      return raw({ t: 'nudge', id: newId(), to }) ? { ok: true } : { ok: false, code: 'rate_limited', retryAfterMs: 500 };
    },
    join: () => void raw({ t: 'lobby_join' }),
    leave: () => void raw({ t: 'lobby_leave' }),
    setStatus(next) {
      status = next;
      raw({ t: 'status', status: next, pm: '' });
    },
    setAllowNudges(allow) {
      allowNudges = allow;
      raw({ t: 'prefs', searchable: false, allowNudges: allow });
    },
    block: (handle) => void raw({ t: 'block', handle }),
    unblock: (handle) => void raw({ t: 'unblock', handle }),
    onFrame: (l) => void frameListeners.push(l),
    onState: (l) => void stateListeners.push(l),
  };
}

/** Browser wiring: the only place in the showcase that opens a socket. */
export function createBrowserLobbyClient(): LobbyClient {
  return createLobbyClient({
    createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
    location: window.location,
  });
}
