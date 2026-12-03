import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { MAX_TOASTS } from './types';
import type { ToastInput, UiState } from './types';

export function addToast(state: UiState, input: ToastInput, at: number): UiState {
  const toast = { ...input, id: state.nextId, at };
  return { ...state, nextId: state.nextId + 1, toasts: [...state.toasts, toast].slice(-MAX_TOASTS) };
}

/** "Kiro @ my-app" whether the host sent the bare folder name or the full label. */
export function windowLabel(selfName: string): string {
  if (!selfName) return 'Kiro Live Messenger';
  return selfName.startsWith('Kiro @ ') ? selfName : `Kiro @ ${selfName}`;
}

const DEMO_SIGN_IN: ToastInput = { kind: 'signedIn', name: 'Demo Crew', text: 'has just signed in', seed: 'demo-crew' };
const PREVIEW = 48;
const preview = (text: string): string => {
  const cps = [...text.replace(/\s+/g, ' ')];
  return cps.length > PREVIEW ? `${cps.slice(0, PREVIEW - 1).join('')}…` : cps.join('');
};

/**
 * Slide-up alerts that are not tied to one crew event: the panel opening, the demo starting,
 * your own status turning online, an accepted contact coming online, a 1:1 message from a
 * contact and a new contact request. The last three open that contact when clicked.
 */
export function systemToast(state: UiState, msg: HostToWebview): ToastInput | null {
  switch (msg.type) {
    case 'init':
      return msg.demoActive ? DEMO_SIGN_IN : { kind: 'signedIn', name: windowLabel(msg.selfName), text: 'has just signed in', seed: msg.selfName || 'you' };
    case 'settings':
      return msg.demoActive && !state.demoActive ? DEMO_SIGN_IN : null;
    case 'status': {
      const before = state.status?.effective;
      if (before === undefined || before === 'online' || msg.status.effective !== 'online') return null;
      const handle = msg.status.network.handle;
      return { kind: 'online', name: handle ? `@${handle}` : windowLabel(state.selfName), text: 'is now online', seed: handle ?? (state.selfName || 'you') };
    }
    case 'net/presence': {
      const before = state.net.contacts.find((u) => u.handle === msg.user.handle);
      if (!before || before.status !== 'offline' || msg.user.status === 'offline') return null;
      const h = msg.user.handle;
      return { kind: 'online', name: `@${h}`, text: 'has just come online', seed: h, open: { handle: h, view: 'chat' } };
    }
    case 'net/message': {
      const from = msg.msg.from;
      if (msg.own || (state.view.tab === 'contacts' && state.view.chat === from)) return null;
      return { kind: 'message', name: `@${from}`, text: preview(msg.msg.text), seed: from, open: { handle: from, view: 'chat' } };
    }
    case 'net/contactRequest':
      if (state.net.requestsIn.includes(msg.from)) return null;
      return { kind: 'request', name: `@${msg.from}`, text: 'wants to add you as a contact', seed: msg.from, open: { handle: msg.from, view: 'request' } };
    case 'crew/promptMessage':
      if (msg.role !== 'user' || msg.from === 'You') return null;
      return {
        kind: 'message',
        name: `Prompt from ${msg.from}`,
        text: preview(msg.text),
        seed: msg.buddyId,
        open: { buddyId: msg.buddyId, view: 'crew' },
      };
    default:
      return null;
  }
}
