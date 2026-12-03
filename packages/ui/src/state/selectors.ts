import type { UiState } from './types';

export type NetGate = 'optin' | 'claim' | 'connecting' | 'ready';

/** What the Lounge and Contacts tabs should show before the real content. */
export function netGate(state: UiState): NetGate {
  const net = state.status?.network;
  if (!net || !net.enabled) return 'optin';
  if (net.handle === null && !net.guest) return 'claim';
  if (net.connection !== 'connected') return 'connecting';
  return 'ready';
}

export function isDemoLounge(state: UiState): boolean {
  return state.status?.network.handle?.endsWith(' (demo)') === true;
}

export function totalUnread(state: UiState): number {
  return Object.values(state.net.unread).reduce((a, b) => a + b, 0);
}
