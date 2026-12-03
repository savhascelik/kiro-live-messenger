import { NUDGE_RECEIVE_MIN_GAP_MS } from '@kiro-live-messenger/protocol';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { systemToast } from './toasts';
import type { UiState } from './types';

export type SoundName = 'signIn' | 'message' | 'nudge' | 'finished';
export type Effect = { sound: SoundName } | { shake: true };

/** Side effects a host message should cause. Pure: the caller runs them. */
export function effectsFor(msg: HostToWebview, state: UiState, lastShakeAt: number, now: number): Effect[] {
  const nudge = (): Effect[] => {
    if (now - lastShakeAt < NUDGE_RECEIVE_MIN_GAP_MS) return [];
    return state.settings.sound ? [{ sound: 'nudge' }, { shake: true }] : [{ shake: true }];
  };
  const sound = (name: SoundName): Effect[] => (state.settings.sound ? [{ sound: name }] : []);
  switch (msg.type) {
    case 'crew/event':
      if (msg.event.kind === 'signedIn') return sound('signIn');
      if (msg.event.kind === 'nudge') return nudge();
      if (msg.event.kind === 'allFinished') return sound('finished');
      return [];
    case 'init':
      return sound('signIn');
    case 'settings':
      return msg.demoActive && !state.demoActive ? sound('signIn') : [];
    case 'net/presence':
      return systemToast(state, msg) ? sound('signIn') : [];
    case 'net/contactRequest':
    case 'crew/promptMessage':
      return systemToast(state, msg) ? sound('message') : [];
    case 'net/nudge':
      return nudge();
    case 'net/message':
      return msg.own ? [] : sound('message');
    default:
      return [];
  }
}

export function shakes(effects: Effect[]): boolean {
  return effects.some((e) => 'shake' in e);
}
