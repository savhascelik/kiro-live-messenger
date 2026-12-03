import { normalizeHandle, sanitizePersonalMessage, serverFrameToWebview } from '@kiro-live-messenger/protocol';
import type { ConnectionState, HostToWebview, NetworkState, NoticeCode, ServerFrame } from '@kiro-live-messenger/protocol';
import type { RelayClientEvent } from '@kiro-live-messenger/net-client';
import { askConsent } from './consent';
import type { NetDeps, RelayClientLike } from './netTypes';

export type { NetDeps, RelayClientLike } from './netTypes';

const FATAL: readonly NoticeCode[] = [
  'handle_taken', 'handle_invalid', 'handle_reserved', 'key_has_other_handle', 'bad_signature', 'bad_version',
];

/** The only owner of the relay client. No client exists unless the network is enabled and a handle is claimed. */
export class NetService {
  private client: RelayClientLike | null = null;
  private unsubscribe: (() => void) | null = null;
  private handle: string | null = null;
  private pending: string | null = null;
  private pmOverride: { value: string; base: string } | null = null;
  private connection: ConnectionState = 'disabled';
  private lastError: NoticeCode | null = null;
  private connKey = '';
  private liveKey = '';
  private unread = 0;

  constructor(private readonly deps: NetDeps) {}

  async init(): Promise<void> {
    await this.reloadIdentity();
  }

  /** Reloads identity from SecretStorage so handle claim/reset in another window syncs immediately. */
  async reloadIdentity(): Promise<void> {
    try {
      const stored = await this.deps.identityStore.load();
      if (stored === null) {
        this.handle = this.pending = this.lastError = null;
      } else if (stored.handle !== null) {
        this.handle = stored.handle;
        if (this.pending === stored.handle) this.pending = null;
        this.lastError = null;
      } else {
        this.handle = null;
      }
    } catch {
      this.deps.log.warn('identity_store_failed');
    }
    this.evaluate();
    this.deps.onState();
  }

  networkState(): NetworkState {
    const s = this.deps.settings();
    return {
      enabled: s.network.enabled,
      connection: this.connection,
      handle: this.handle ?? this.pending,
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
    const pm = this.personalMessage();
    const connKey = `${handle}|${s.network.serverUrl}`;
    const liveKey = `${effective}|${s.network.searchable}|${s.network.allowNudges}|${pm}`;
    const prefs = { searchable: s.network.searchable, allowNudges: s.network.allowNudges };
    if (this.client && connKey === this.connKey) {
      if (liveKey === this.liveKey) return;
      this.liveKey = liveKey;
      this.client.setStatus(effective, pm);
      this.client.setPrefs(prefs);
      return;
    }
    this.drop();
    this.connKey = connKey;
    this.liveKey = liveKey;
    const client = this.deps.createClient({
      url: s.network.serverUrl, version: this.deps.version, identityStore: this.deps.identityStore,
      now: Date.now, random: Math.random,
      setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
    });
    this.client = client;
    this.unsubscribe = client.on((e) => this.onEvent(e));
    void client.connect({ handle, status: effective, pm, prefs });
  }

  /** Single-step Sign-In card consent: writes settings + prefs and connects immediately. */
  async signIn(raw: string, searchable: boolean, allowNudges: boolean): Promise<void> {
    const handle = normalizeHandle(raw);
    if (!handle) return this.notice('invalid_handle');
    this.lastError = null;
    this.pending = handle;
    await this.deps.enableNetwork();
    await this.deps.writePrefs(searchable, allowNudges);
    this.evaluate();
    this.deps.onState();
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
    const override = { value: result.text, base: this.deps.settings().personalMessage };
    this.pmOverride = override;
    this.client?.setStatus(this.deps.effective() === 'online' ? 'online' : 'busy', result.text);
    this.deps.onState();
    void Promise.resolve(this.deps.writePersonalMessage(result.text)).finally(() => {
      if (this.pmOverride === override) this.pmOverride = null;
      this.evaluate();
      this.deps.onState();
    });
  }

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

  dispose(): void { this.drop(); }

  private use(fn: (client: RelayClientLike) => unknown): void {
    if (this.client) fn(this.client);
    else this.notice(this.deps.settings().network.enabled ? 'connection_lost' : 'network_disabled');
  }

  private personalMessage(): string {
    const cur = this.deps.settings().personalMessage;
    if (this.pmOverride && cur !== this.pmOverride.base) this.pmOverride = null;
    return this.pmOverride ? this.pmOverride.value : cur;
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
      this.pending = this.handle = null;
      const keep = this.lastError;
      this.drop();
      this.lastError = keep;
      this.connection = 'error';
    }
    this.deps.onState();
  }

  private onFrame(frame: ServerFrame): void {
    const client = this.client;
    const msgs = serverFrameToWebview(frame, { selfHandle: this.handle, searchQuery: (id) => client?.searchQuery(id) ?? '' });
    if (!this.deps.alerts?.onFrame(frame, this.handle, msgs)) for (const msg of msgs) this.deps.post(msg);
    const incoming =
      frame.t === 'nudge_in' || frame.t === 'contact_request' || (frame.t === 'dm_msg' && frame.msg.from !== this.handle);
    if (incoming && !this.deps.viewVisible()) {
      this.unread++;
      this.deps.onUnread(this.unread);
    }
  }
}
