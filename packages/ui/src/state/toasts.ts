import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { MAX_TOASTS } from './types';
import type { ToastInput, UiState } from './types';

export function addToast(state: UiState, input: ToastInput, at: number): UiState {
  const toast = { ...input, id: state.nextId, at };
  return { ...state, nextId: state.nextId + 1, toasts: [...state.toasts, toast].slice(-MAX_TOASTS) };
}

const selfLabel = (state: UiState): string => (state.selfName ? `Kiro @ ${state.selfName}` : 'Kiro Live Messenger');

/**
 * System alerts that are not tied to one crew event: the panel opening, the demo starting,
 * your own status turning online, and somebody joining the lounge.
 */
export function systemToast(state: UiState, msg: HostToWebview): ToastInput | null {
  switch (msg.type) {
    case 'init':
      return msg.demoActive
        ? { kind: 'signedIn', name: 'Demo Crew', text: 'has just signed in', seed: 'demo-crew' }
        : { kind: 'signedIn', name: msg.selfName ? `Kiro @ ${msg.selfName}` : 'Kiro Live Messenger', text: 'has just signed in', seed: msg.selfName || 'you' };
    case 'settings':
      return msg.demoActive && !state.demoActive ? { kind: 'signedIn', name: 'Demo Crew', text: 'has just signed in', seed: 'demo-crew' } : null;
    case 'status': {
      const before = state.status?.effective;
      if (before === undefined || before === 'online' || msg.status.effective !== 'online') return null;
      const handle = msg.status.network.handle;
      return { kind: 'online', name: handle ? `@${handle}` : selfLabel(state), text: 'is now online', seed: handle ?? (state.selfName || 'you') };
    }
    case 'net/lobbyMember': {
      if (!msg.joined || msg.user.handle === state.status?.network.handle) return null;
      const known = state.net.lobby.members.some((u) => u.handle === msg.user.handle);
      return known ? null : { kind: 'joined', name: `@${msg.user.handle}`, text: 'has just joined the Lounge', seed: msg.user.handle };
    }
    default:
      return null;
  }
}
