import { HEARTBEAT_MS, HELLO_TIMEOUT_MS, IDLE_TIMEOUT_MS, parseServerFrame } from '@kiro-live-messenger/protocol';
import type { ClientFrame, ConnectionState, NoticeCode, PresenceStatus, ServerFrame } from '@kiro-live-messenger/protocol';
import { backoffDelay } from './backoff';
import { generateIdentity, isStoredIdentity, signChallenge } from './identity';
import type { IdentityStore, StoredIdentity } from './identity';
import { OutboundGuard } from './outbound';
import type { Prepared } from './outbound';
import type { SocketLike } from './socket';
import { validateServerUrl } from './url';

export interface RelayClientOptions {
  url: string;
  version: string;
  identityStore: IdentityStore;
  createSocket(url: string): SocketLike;
  now(): number;
  random(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}
export interface Prefs {
  searchable: boolean;
  allowNudges: boolean;
}
export interface ConnectParams {
  handle: string;
  status: PresenceStatus;
  pm: string;
  prefs: Prefs;
}
export type RelayClientEvent =
  | { type: 'state'; state: ConnectionState; handle: string | null; lastError: NoticeCode | null }
  | { type: 'frame'; frame: ServerFrame }
  | { type: 'notice'; level: 'info' | 'error'; code: NoticeCode; retryAfterMs: number | null };

const FATAL_HELLO = ['handle_taken', 'handle_invalid', 'handle_reserved', 'key_has_other_handle', 'bad_signature', 'bad_version'];

export abstract class RelayConnection {
  protected readonly listeners = new Set<(e: RelayClientEvent) => void>();
  protected readonly guard: OutboundGuard;
  protected readonly searches = new Map<string, string>();
  protected socket: SocketLike | null = null;
  protected identity: StoredIdentity | null = null;
  protected params: ConnectParams | null = null;
  protected state: ConnectionState = 'disabled';
  protected handle: string | null = null;
  protected lastError: NoticeCode | null = null;
  protected attempt = 0;
  protected counter = 0;
  protected lastRx = 0;
  protected lobbyWanted = false;
  private gen = 0;
  private timers = { hello: null as unknown, retry: null as unknown, beat: null as unknown };

  constructor(private readonly opts: RelayClientOptions) {
    this.guard = new OutboundGuard(opts.now);
  }

  on(listener: (e: RelayClientEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async connect(params: ConnectParams): Promise<void> {
    this.stop();
    const gen = this.gen;
    const stale = (): boolean => gen !== this.gen || this.params !== params;
    this.params = params;
    this.attempt = 0;
    const checked = validateServerUrl(this.opts.url);
    if (!checked.ok) return this.setState('error', 'invalid_server_url');
    try {
      const stored = await this.opts.identityStore.load();
      if (stale()) return;
      const identity = isStoredIdentity(stored) ? stored : generateIdentity();
      if (identity !== stored) await this.opts.identityStore.save(identity);
      if (stale()) return;
      this.identity = identity;
    } catch {
      if (stale()) return;
      return this.setState('error', 'connection_lost');
    }
    this.open(checked.url, 'connecting');
  }

  disconnect(): void {
    this.stop();
    this.params = null;
    this.lobbyWanted = false;
    this.setState('disabled', null);
  }


  protected sendFrame(frame: ClientFrame): boolean {
    try {
      this.socket?.send(JSON.stringify(frame));
      return this.socket !== null;
    } catch {
      return false;
    }
  }

  protected notice(code: NoticeCode, retryAfterMs: number | null): false {
    this.emit({ type: 'notice', level: 'error', code, retryAfterMs });
    return false;
  }

  private open(url: string, state: ConnectionState): void {
    this.setState(state, this.lastError);
    let socket: SocketLike;
    try {
      socket = this.opts.createSocket(url);
    } catch {
      return this.reconnect();
    }
    this.socket = socket;
    this.lastRx = this.opts.now();
    this.timers.hello = this.opts.setTimeout(() => this.drop(), HELLO_TIMEOUT_MS);
    socket.onmessage = (data) => {
      if (this.socket !== socket) return;
      this.lastRx = this.opts.now();
      const frame = parseServerFrame(data);
      if (frame) this.onFrame(frame);
    };
    socket.onclose = () => this.socket === socket && this.drop();
    socket.onerror = () => undefined;
  }

  private onFrame(frame: ServerFrame): void {
    switch (frame.t) {
      case 'challenge':
        this.clearTimer('hello');
        return this.sendHello(frame.nonce);
      case 'welcome':
        this.attempt = 0;
        this.handle = frame.handle;
        this.setState('connected', null);
        this.saveHandle(frame.handle);
        if (this.lobbyWanted) this.sendFrame({ t: 'lobby_join' });
        this.startHeartbeat();
        return this.emit({ type: 'frame', frame });
      case 'hello_error':
        return this.onHelloError(frame.code);
      case 'error':
        return void this.emit({ type: 'notice', level: 'error', code: frame.code, retryAfterMs: frame.retryAfterMs });
      case 'pong':
        return;
      default:
        return this.emit({ type: 'frame', frame });
    }
  }

  private sendHello(nonce: string): void {
    const { identity, params } = this;
    if (!identity || !params) return;
    const signature = signChallenge(identity, nonce, params.handle);
    this.sendFrame({
      t: 'hello', v: 1, client: 'extension', status: params.status, pm: params.pm, prefs: params.prefs,
      auth: { kind: 'key', handle: params.handle, publicKey: identity.publicKey, signature },
    });
  }

  private onHelloError(code: NoticeCode): void {
    this.detach();
    if (FATAL_HELLO.includes(code)) return this.setState('error', code);
    this.lastError = code;
    this.reconnect(code === 'too_many_connections' ? 60000 : undefined);
  }

  private saveHandle(handle: string): void {
    if (!this.identity || this.identity.handle === handle) return;
    this.identity = { ...this.identity, handle };
    this.opts.identityStore.save(this.identity).catch(() => undefined);
  }

  private startHeartbeat(): void {
    this.clearTimer('beat');
    this.timers.beat = this.opts.setTimeout(() => {
      if (this.opts.now() - this.lastRx > IDLE_TIMEOUT_MS) return this.drop();
      this.sendFrame({ t: 'ping' });
      this.startHeartbeat();
    }, HEARTBEAT_MS);
  }

  private drop(): void {
    this.detach();
    this.reconnect();
  }

  private reconnect(delayMs?: number): void {
    if (!this.params) return;
    this.clearTimer('retry');
    this.setState('reconnecting', this.lastError);
    const delay = delayMs ?? backoffDelay(this.attempt++, this.opts.random);
    this.timers.retry = this.opts.setTimeout(() => {
      const checked = validateServerUrl(this.opts.url);
      if (checked.ok && this.params) this.open(checked.url, 'reconnecting');
    }, delay);
  }

  private detach(): void {
    const socket = this.socket;
    this.socket = null;
    this.clearTimer('hello');
    this.clearTimer('beat');
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      try {
        socket.close(1000);
      } catch {
        /* already closed */
      }
    }
  }

  /** Bumps the connect generation so an in-flight connect() never opens a socket afterwards. */
  private stop(): void {
    this.gen++;
    this.detach();
    this.clearTimer('retry');
    this.lastError = null;
  }

  private clearTimer(name: 'hello' | 'retry' | 'beat'): void {
    if (this.timers[name] !== null) this.opts.clearTimeout(this.timers[name]);
    this.timers[name] = null;
  }

  protected setState(state: ConnectionState, lastError: NoticeCode | null): void {
    this.state = state;
    this.lastError = lastError;
    if (state === 'disabled' || state === 'error') this.handle = state === 'error' ? this.handle : null;
    this.emit({ type: 'state', state, handle: this.handle, lastError });
  }

  protected emit(event: RelayClientEvent): void {
    for (const l of this.listeners) l(event);
  }
}
