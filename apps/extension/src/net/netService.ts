import { normalizeHandle, sanitizePersonalMessage, serverFrameToWebview } from '@kiro-live-messenger/protocol';
import type {
  ConnectionState,
  EffectiveStatus,
  HostToWebview,
  NetworkState,
  NoticeCode,
  ServerFrame,
} from '@kiro-live-messenger/protocol';
import type { IdentityStore, RelayClient, RelayClientEvent, RelayClientOptions } from '@kiro-live-messenger/net-client';
import type { Settings } from '../config';
import type { Logger } from '../log';
import { askConsent } from './consent';
import type { ConsentDeps } from './consent';

export type RelayClientLike = Pick<
  RelayClient,
  | 'connect' | 'disconnect' | 'on' | 'setStatus' | 'setPrefs' | 'joinLobby' | 'leaveLobby' | 'sayLobby' | 'sendDm'
  | 'nudge' | 'search' | 'addContact' | 'respondContact' | 'removeContact' | 'block' | 'unblock' | 'searchQuery'
>;

export interface NetDeps {
  version: string;
  settings(): Settings;
  effective(): EffectiveStatus;
  identityStore: IdentityStore & { clear(): Promise<void> };
  createClient(options: Omit<RelayClientOptions, 'createSocket'>): RelayClientLike;
  post(msg: HostToWebview): void;
  memento: { get(key: string): unknown; update(key: string, value: unknown): PromiseLike<void> };
  consent: ConsentDeps;
  enableNetwork(): PromiseLike<void>;
  writePrefs(searchable: boolean, allowNudges: boolean): PromiseLike<void>;
  confirmReset(): PromiseLike<boolean>;
  viewVisible(): boolean;
  onUnread(count: number): void;
  onState(): void;
  log: Logger;
}

const PM_KEY = 'klm.personalMessage';
const FATAL: readonly NoticeCode[] = [
  'handle_taken', 'handle_invalid', 'handle_reserved', 'key_has_other_handle', 'bad_signature', 'bad_version',
];

/** The only owner of the relay client. No client exists unless the network is enabled and a handle is claimed. */
export class NetService {
  private client: RelayClientLike | null = null;
  private unsubscribe: (() => void) | null = null;
  private handle: string | null = null;
  private pending: string | null = null;
  private connection: ConnectionState = 'disabled';
  private lastError: NoticeCode | null = null;
  private connKey = '';
  private liveKey = '';
  private unread = 0;

  constructor(private readonly deps: NetDeps) {}

  async init(): Promise<void> {
    try {
      this.handle = (await this.deps.identityStore.load())?.handle ?? null;
    } catch {
      this.deps.log.warn('identity_store_failed');
    }
    this.evaluate();
  }

  networkState(): NetworkState {
    const s = this.deps.settings();
    return {
      enabled: s.network.enabled,
      connection: this.connection,
      handle: this.handle ?? this.pending,
      guest: false,
      searchable: s.network.searchable,
      allowNudges: s.network.allowNudges,
      personalMessage: this.personalMessage(),
      lastError: this.lastError,
    };
  }

  /** Runs on settings change, identity change and effective status change. */
  evaluate(): void {
    const s = this.deps.settings();
    const effective = this.deps.effective();
    const handle = this.pending ?? this.handle;
    if (!s.network.enabled || !handle || effective === 'offline') {
      this.drop();
      return this.deps.onState();
    }
    const connKey = `${handle}|${s.network.serverUrl}`;
    const liveKey = `${effective}|${s.network.searchable}|${s.network.allowNudges}`;
    const prefs = { searchable: s.network.searchable, allowNudges: s.network.allowNudges };
    if (this.client && connKey === this.connKey) {
      if (liveKey === this.liveKey) return;
      this.liveKey = liveKey;
      this.client.setStatus(effective, this.personalMessage());
      this.client.setPrefs(prefs);
      if (effective === 'online') this.client.joinLobby();
      else this.client.leaveLobby();
      return;
    }
    this.drop();
    this.connKey = connKey;
    this.liveKey = liveKey;
    const client = this.deps.createClient({
      url: s.network.serverUrl,
      version: this.deps.version,
      identityStore: this.deps.identityStore,
      now: Date.now,
      random: Math.random,
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
    });
    this.client = client;
    this.unsubscribe = client.on((e) => this.onEvent(e));
    void client.connect({ handle, status: effective, pm: this.personalMessage(), prefs });
    if (effective === 'online') client.joinLobby();
  }

  async claimHandle(raw: string): Promise<void> {
    const handle = normalizeHandle(raw);
    if (!handle) return this.notice('invalid_handle');
    if (!this.deps.settings().network.enabled) return this.notice('network_disabled');
    this.lastError = null;
    this.pending = handle;
    this.evaluate();
  }

  async optIn(): Promise<void> {
    if (this.deps.settings().network.enabled) return;
    if (await askConsent(this.deps.consent)) await this.deps.enableNetwork();
    else this.notice('consent_declined', 'info');
  }

  async resetIdentity(): Promise<void> {
    if (!(await this.deps.confirmReset())) return;
    this.drop();
    this.handle = this.pending = null;
    try {
      await this.deps.identityStore.clear();
    } catch {
      this.deps.log.warn('identity_store_failed');
    }
    this.deps.onState();
  }

  async setPrefs(searchable: boolean, allowNudges: boolean): Promise<void> {
    await this.deps.writePrefs(searchable, allowNudges);
  }

  setPersonalMessage(text: string): void {
    const result = sanitizePersonalMessage(text);
    if (!result.ok) return this.notice(result.reason);
    void this.deps.memento.update(PM_KEY, result.text);
    this.client?.setStatus(this.deps.effective() === 'online' ? 'online' : 'busy', result.text);
    this.deps.onState();
  }

  lobbyJoin(): void { this.use((c) => c.joinLobby()); }
  lobbyLeave(): void { this.use((c) => c.leaveLobby()); }
  sayLobby(text: string): void { this.use((c) => c.sayLobby(text)); }
  sendDm(to: string, text: string): void { this.use((c) => c.sendDm(to, text)); }
  nudge(to: string): void { this.use((c) => c.nudge(to)); }
  search(query: string): void { this.use((c) => c.search(query)); }
  contactAdd(handle: string): void { this.use((c) => c.addContact(handle)); }
  contactRespond(handle: string, accept: boolean): void { this.use((c) => c.respondContact(handle, accept)); }
  contactRemove(handle: string): void { this.use((c) => c.removeContact(handle)); }
  block(handle: string): void { this.use((c) => c.block(handle)); }
  unblock(handle: string): void { this.use((c) => c.unblock(handle)); }

  onViewVisible(): void {
    this.unread = 0;
    this.deps.onUnread(0);
  }

  dispose(): void {
    this.drop();
  }

  private use(fn: (client: RelayClientLike) => unknown): void {
    if (this.client) fn(this.client);
    else this.notice(this.deps.settings().network.enabled ? 'connection_lost' : 'network_disabled');
  }

  private personalMessage(): string {
    const v = this.deps.memento.get(PM_KEY);
    return typeof v === 'string' ? v : '';
  }

  private drop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.client?.disconnect();
    this.client = null;
    this.connKey = this.liveKey = '';
    this.connection = 'disabled';
  }

  private notice(code: NoticeCode, level: 'info' | 'error' = 'error'): void {
    this.deps.post({ type: 'net/notice', level, code, retryAfterMs: null });
  }

  private onEvent(e: RelayClientEvent): void {
    if (e.type === 'notice') return this.deps.post({ type: 'net/notice', level: e.level, code: e.code, retryAfterMs: e.retryAfterMs });
    if (e.type === 'frame') return this.onFrame(e.frame);
    this.connection = e.state;
    this.lastError = e.lastError;
    this.deps.log.info('net_state', { state: e.state });
    if (e.state === 'connected' && e.handle) {
      this.handle = e.handle;
      this.pending = null;
    }
    if (e.state === 'error' && e.lastError && FATAL.includes(e.lastError)) {
      this.notice(e.lastError);
      this.pending = null;
      this.handle = null;
      const keep = this.lastError;
      this.drop();
      this.lastError = keep;
      this.connection = 'error';
    }
    this.deps.onState();
  }

  private onFrame(frame: ServerFrame): void {
    const client = this.client;
    for (const msg of serverFrameToWebview(frame, { selfHandle: this.handle, searchQuery: (id) => client?.searchQuery(id) ?? '' })) {
      this.deps.post(msg);
    }
    const incoming = frame.t === 'nudge_in' || (frame.t === 'dm_msg' && frame.msg.from !== this.handle);
    if (incoming && !this.deps.viewVisible()) {
      this.unread++;
      this.deps.onUnread(this.unread);
    }
  }
}