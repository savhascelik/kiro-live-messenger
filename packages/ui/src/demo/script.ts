import type { CrewBuddyView, HostToWebview, SummaryCard } from '@kiro-live-messenger/protocol';

/** One scripted host message, `at` seconds after the loop starts. */
export interface DemoStep {
  at: number;
  msg: HostToWebview;
}
export const LOOP_SECONDS = 60;

const APP = 'window:c:/demo/my-app';
const API = 'window:c:/demo/api-server';
const SUB_A = 'session:sess_7f3a91c2';
const SUB_B = 'session:sess_b81e04d9';

function buddy(id: string, displayName: string, kind: 'window' | 'subagent', now: number, self = false): CrewBuddyView {
  return {
    id,
    kind,
    displayName,
    status: 'online',
    personalMessage: 'Idle',
    typing: false,
    running: false,
    isSelf: self,
    workflowId: kind === 'subagent' ? 'wf_demo42' : null,
    avatarSeed: id,
    lastEventAt: now,
  };
}

const SUMMARY = (id: string, now: number): SummaryCard => ({
  buddyId: id,
  displayName: 'Kiro @ my-app',
  startedAt: now - 32000,
  endedAt: now,
  toolCounts: { write: 6, read: 9, shell: 4, web: 0, workflow: 0, other: 1 },
  toolTotal: 20,
  files: ['app.ts', 'routes.ts', 'app.test.ts', 'config.json', 'README.md'],
  moreFiles: 0,
  tests: { pass: 12, fail: 0 },
});

/** The crew half of the loop: windows, workflow subagents, a failing test, a summary. */
export function buildCrewScript(t0: number): DemoStep[] {
  const roster = new Map<string, CrewBuddyView>();
  const steps: DemoStep[] = [];
  const snapshot = (at: number): void => {
    const buddies = [...roster.values()].map((b) => ({ ...b, lastEventAt: t0 + at * 1000 }));
    const runningCount = buddies.filter((b) => b.running).length;
    const windowRunning = Boolean(roster.get(APP)?.running || roster.get(SUB_A)?.running || roster.get(SUB_B)?.running);
    steps.push({ at, msg: { type: 'crew/snapshot', buddies, activity: { anyRunning: runningCount > 0, windowRunning, runningCount } } });
  };
  const add = (at: number, b: CrewBuddyView, signIn = true): void => {
    roster.set(b.id, b);
    snapshot(at);
    if (signIn) steps.push({ at, msg: { type: 'crew/event', event: { kind: 'signedIn', buddyId: b.id, displayName: b.displayName } } });
  };
  const patch = (at: number, id: string, p: Partial<CrewBuddyView>): void => {
    const cur = roster.get(id);
    if (cur) roster.set(id, { ...cur, ...p });
    snapshot(at);
  };
  const work = (at: number, id: string, pm: string): void => patch(at, id, { running: true, typing: true, personalMessage: pm });
  const stop = (at: number, id: string, pm: string): void => patch(at, id, { running: false, typing: false, personalMessage: pm });
  const name = (id: string): string => roster.get(id)?.displayName ?? id;
  const event = (at: number, e: Extract<HostToWebview, { type: 'crew/event' }>['event']): void => {
    steps.push({ at, msg: { type: 'crew/event', event: e } });
  };

  add(0, buddy(APP, 'Kiro @ my-app', 'window', t0, true), false);
  work(2, APP, 'Thinking...');
  event(2, { kind: 'taskStarted', buddyId: APP, displayName: name(APP) });
  add(5, buddy(API, 'Kiro @ api-server', 'window', t0));
  work(6, APP, 'Editing app.ts');
  add(8, buddy(SUB_A, 'Crew wf_demo42 \u00b7 sess_7f3a91c2', 'subagent', t0), false);
  event(8, { kind: 'workflowActivity', buddyId: SUB_A, displayName: name(SUB_A), label: 'Workflow wf_demo42 started' });
  work(8, SUB_A, 'Running workflow step 1');
  work(9, API, 'Reading routes.ts');
  add(10, buddy(SUB_B, 'Crew wf_demo42 \u00b7 sess_b81e04d9', 'subagent', t0), false);
  work(10, SUB_B, 'Running workflow step 2');
  work(12, APP, 'Running npm test');
  work(18, APP, 'Test failed: 1 failing');
  event(18, { kind: 'nudge', buddyId: APP, displayName: name(APP), reason: 'testFailed' });
  work(22, APP, 'Fixing app.ts');
  work(30, APP, 'Tests passing');
  stop(34, APP, 'Finished');
  event(34, { kind: 'summary', summary: SUMMARY(APP, t0 + 34000) });
  work(36, API, 'Searching the web');
  stop(40, SUB_A, 'Step 1 done');
  stop(46, SUB_B, 'Step 2 done');
  stop(50, API, 'Finished');
  event(54, { kind: 'allFinished', at: t0 + 54000 });
  return steps;
}
