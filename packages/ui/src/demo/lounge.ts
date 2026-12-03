import type { ChatMsg, UserPresence } from '@kiro-live-messenger/protocol';
import type { DemoStep } from './script';

export const DEMO_SELF = 'you (demo)';

function member(handle: string, status: 'online' | 'busy', pm: string, allowNudges: boolean): UserPresence {
  return { handle, status, pm, guest: false, allowNudges };
}

export const CAST: UserPresence[] = [
  member('pixel_pam', 'online', 'waiting on a build', true),
  member('byte_bob', 'online', 'agent is thinking', true),
  member('null_nora', 'busy', 'in the zone', false),
];

/** Drops in and out of the lounge every loop, so the "joined the Lounge" alert shows up in the demo. */
const GUEST = member('retro_rae', 'online', 'just installed the hook', true);
const LINES: [string, string][] = [
  ['pixel_pam', 'my agent has been planning for 3 minutes'],
  ['byte_bob', 'same here, coffee time'],
  ['null_nora', 'tests are green on the second try'],
  ['pixel_pam', 'anyone else watching the typing dots?'],
  ['byte_bob', 'try the nudge button, it still works'],
  ['null_nora', 'back to the grind, see you all later'],
  ['pixel_pam', 'prompt done, shipping it'],
];

export function chat(id: string, from: string, text: string, at: number, to: string | null = null): ChatMsg {
  return { id, from, to, text, at };
}

/** The lounge half of the loop. The first loop also seeds the member list and a short backlog. */
export function buildLoungeScript(t0: number, loop: number): DemoStep[] {
  const steps: DemoStep[] = [];
  if (loop === 0) {
    const backlog = [chat('d-b1', 'byte_bob', 'welcome to the lounge', t0 - 60000), chat('d-b2', 'pixel_pam', 'hello from the queue', t0 - 30000)];
    steps.push({ at: 0, msg: { type: 'net/lobby', members: CAST, backlog } });
  }
  steps.push({ at: 18, msg: { type: 'net/lobbyMember', user: GUEST, joined: true } });
  steps.push({ at: 54, msg: { type: 'net/lobbyMember', user: GUEST, joined: false } });
  LINES.forEach(([from, text], i) => {
    const at = 6 + i * 8;
    steps.push({ at, msg: { type: 'net/message', channel: 'lobby', own: false, msg: chat(`d${loop}-${i}`, from, text, t0 + at * 1000) } });
  });
  return steps;
}
