import type { EffectiveStatus, HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';
import type { IdentityStore, RelayClient, RelayClientOptions } from '@kiro-live-messenger/net-client';
import type { Settings } from '../config';
import type { Logger } from '../log';
import type { ConsentDeps } from './consent';

export type RelayClientLike = Pick<
  RelayClient,
  | 'connect' | 'disconnect' | 'on' | 'setStatus' | 'setPrefs' | 'sendDm'
  | 'nudge' | 'search' | 'addContact' | 'respondContact' | 'removeContact' | 'block' | 'unblock' | 'searchQuery'
>;

export interface NetDeps {
  version: string;
  settings(): Settings;
  effective(): EffectiveStatus;
  identityStore: IdentityStore & { clear(): Promise<void> };
  createClient(options: Omit<RelayClientOptions, 'createSocket'>): RelayClientLike;
  post(msg: HostToWebview): void;
  consent: ConsentDeps;
  enableNetwork(): PromiseLike<void>;
  writePrefs(searchable: boolean, allowNudges: boolean): PromiseLike<void>;
  writePersonalMessage(text: string): PromiseLike<void>;
  confirmReset(): PromiseLike<boolean>;
  viewVisible(): boolean;
  onUnread(count: number): void;
  onState(): void;
  /** Optional IDE alerts; returns true when it delivers the webview messages itself. */
  alerts?: { onFrame(frame: ServerFrame, self: string | null, msgs: HostToWebview[]): boolean };
  log: Logger;
}
