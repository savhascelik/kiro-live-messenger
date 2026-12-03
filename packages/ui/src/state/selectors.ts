import type { UiState } from './types';

export type NetGate = 'optin' | 'claim' | 'connecting' | 'ready';

/** What the Contacts tab should show before the real content. */
export function netGate(state: UiState): NetGate {
  const net = state.status?.network;
  if (!net || !net.enabled) return 'optin';
  if (net.handle === null) return 'claim';
  if (net.connection !== 'connected') return 'connecting';
  return 'ready';
}


/** Contacts tab badge: unread 1:1 messages plus pending contact requests. */
export function totalUnread(state: UiState): number {
  return Object.values(state.net.unread).reduce((a, b) => a + b, 0) + state.net.requestsIn.length;
}
