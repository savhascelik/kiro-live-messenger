import type { NoticeCode } from './webview';

export type StatusMode = 'auto' | 'online' | 'busy' | 'offline';
export type EffectiveStatus = 'online' | 'busy' | 'offline';
export type PresenceStatus = 'online' | 'busy';
export type ConnectionState = 'disabled' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface NetworkState {
  enabled: boolean;
  connection: ConnectionState;
  handle: string | null;
  searchable: boolean;
  allowNudges: boolean;
  personalMessage: string;
  lastError: NoticeCode | null;
}

export interface StatusState {
  mode: StatusMode;
  effective: EffectiveStatus;
  anyRunning: boolean;
  windowRunning: boolean;
  network: NetworkState;
}