import type { ChatMsg, CrewBuddyView, SummaryCard, UserPresence } from '../src';

export const presence: UserPresence = { handle: 'alice_1', status: 'online', pm: 'hi', guest: false, allowNudges: true };
export const chatMsg: ChatMsg = { id: 'm1', from: 'alice_1', to: null, text: 'hello', at: 1000 };
export const buddy: CrewBuddyView = {
  id: 'window:e:\\repo', kind: 'window', displayName: 'Kiro @ repo', status: 'online', personalMessage: 'editing',
  typing: false, running: true, isSelf: false, workflowId: null, avatarSeed: 'repo', lastEventAt: 5,
};
export const summary: SummaryCard = {
  buddyId: 'window:e:\\repo', displayName: 'Kiro @ repo', startedAt: 1, endedAt: 2,
  toolCounts: { write: 1, read: 2, shell: 0, web: 0, workflow: 0, other: 0 }, toolTotal: 3,
  files: ['a.ts'], moreFiles: 0, tests: { pass: 1, fail: 0 },
};
export const settings = { sound: true, notifyKiroFinished: true, demoMode: 'auto' } as const;
export const network = {
  enabled: false, connection: 'disabled', handle: null, guest: false, searchable: false,
  allowNudges: false, personalMessage: '', lastError: null,
} as const;
export const status = { mode: 'auto', effective: 'busy', anyRunning: false, network } as const;
export const setup = {
  trusted: true, nodeVersion: 'v24.0.0', nodeOk: true, install: 'missing', working: false,
  paths: { hookFile: 'h', recorder: 'r', streamDir: 's' },
} as const;