import { describe, expect, it } from 'vitest';
import type { CrewUiEvent } from '@kiro-live-messenger/protocol';
import { CrewModel } from '../src/model/crewModel';
import { rec } from './helpers';

const SELF = 'e:\\repo\\alpha';
const OTHER = 'e:\\repo\\Beta\\';

function make(start = 1_000_000) {
  let t = start;
  const model = new CrewModel({ now: () => t, selfCwd: SELF, selfName: 'alpha' });
  return { model, set: (v: number) => (t = v), advance: (ms: number) => (t += ms), now: () => t };
}
const kinds = (events: CrewUiEvent[]) => events.map((e) => e.kind);

describe('CrewModel scenario', () => {
  it('walks a window run and a subagent run through the expected events', () => {
    const { model, set } = make(1_010_000);
    const e1 = model.apply(
      [
        rec.start(1_000_000, 'sess_a', OTHER),
        rec.prompt(1_000_100, 'sess_a', 'user', OTHER),
        rec.tool(1_000_200, 'sess_a', 'fs_write', undefined, OTHER),
        rec.file(1_000_300, 'sess_a', 'x.ts', OTHER),
        rec.tool(1_000_400, 'sess_a', 'execute_pwsh', 'fail', OTHER),
        rec.stop(1_000_500, 'sess_a', OTHER),
      ],
      false,
    );
    expect(kinds(e1)).toEqual(['signedIn', 'taskStarted', 'nudge', 'summary']);
    const summary = e1[3];
    expect(summary).toMatchObject({
      kind: 'summary',
      summary: { displayName: 'Kiro @ Beta', toolTotal: 2, files: ['x.ts'], tests: { pass: 0, fail: 1 } },
    });
    if (summary?.kind === 'summary') expect(summary.summary.toolCounts).toMatchObject({ write: 1, shell: 1 });

    const e2 = model.apply(
      [
        rec.prompt(1_001_000, 'sess_wf1234567890abc', 'workflow', 'e:\\repo\\Beta', 'wf_abcdef123456'),
        rec.tool(1_001_100, 'sess_wf1234567890abc', 'read_file', undefined, 'e:\\repo\\Beta'),
        rec.stop(1_001_200, 'sess_wf1234567890abc', 'e:\\repo\\Beta'),
      ],
      false,
    );
    expect(kinds(e2)).toEqual(['signedIn', 'workflowActivity', 'summary']);
    expect(e2[0]).toMatchObject({ buddyId: 'session:sess_wf1234567890abc', displayName: 'Crew wf_abcdef1 · sess_wf123456' });

    set(1_010_000);
    const view = model.snapshot();
    expect(view.map((b) => b.id)).toEqual(['window:e:/repo/alpha', 'session:sess_wf1234567890abc', 'window:e:/repo/beta']);
    expect(view.find((b) => b.id === 'window:e:/repo/beta')).toMatchObject({
      displayName: 'Kiro @ Beta',
      running: false,
      status: 'online',
      personalMessage: 'Done · 2 tools, 1 files',
    });
    expect(view[1]).toMatchObject({ kind: 'subagent', personalMessage: 'Step finished', workflowId: 'wf_abcdef123456' });
  });

  it('classifies orchestrator prompts as workflow activity, never as a user task', () => {
    const { model } = make();
    const ev = model.apply([rec.prompt(1_000_000, 's1', 'orchestrator', OTHER)], false);
    expect(kinds(ev)).toEqual(['signedIn', 'workflowActivity']);
    expect(ev[1]).toMatchObject({ label: 'Workflow update' });
  });

  it('shows tools live in the personal message and typing for 8 s', () => {
    const { model, set } = make(2_000_000);
    model.apply([rec.prompt(1_999_000, 's1', 'user', OTHER), rec.tool(2_000_000, 's1', 'fs_write', undefined, OTHER)], false);
    model.apply([rec.file(2_000_001, 's1', 'a.ts', OTHER)], false);
    const buddy = () => model.snapshot().find((b) => !b.isSelf)!;
    expect(buddy()).toMatchObject({ running: true, typing: true, personalMessage: '✍️ Writing code · a.ts' });
    set(2_009_000);
    expect(buddy().typing).toBe(false);
  });

  it('emits no events while replaying but still updates state', () => {
    const { model } = make();
    const ev = model.apply([rec.prompt(999_000, 's1', 'user', OTHER), rec.tool(999_100, 's1', 'x', 'fail', OTHER)], true);
    expect(ev).toEqual([]);
    expect(model.activity()).toEqual({ anyRunning: true, windowRunning: false, runningCount: 1 });
    expect(model.apply([rec.stop(999_200, 's1', OTHER)], false).map((e) => e.kind)).toEqual(['summary']);
  });

  it('tracks windowRunning per workspace including .worktrees and subagents while excluding other windows', () => {
    const { model } = make();
    expect(model.activity()).toEqual({ anyRunning: false, windowRunning: false, runningCount: 0 });
    model.apply([rec.prompt(1_000_000, 's_other', 'user', OTHER)], false);
    expect(model.activity()).toEqual({ anyRunning: true, windowRunning: false, runningCount: 1 });
    model.apply([rec.prompt(1_000_100, 's_wt', 'workflow', 'E:\\Repo\\Alpha\\.worktrees\\worker-1', 'wf_1')], false);
    expect(model.activity()).toEqual({ anyRunning: true, windowRunning: true, runningCount: 2 });
    model.apply([rec.stop(1_000_200, 's_wt', 'E:\\Repo\\Alpha\\.worktrees\\worker-1')], false);
    expect(model.activity()).toEqual({ anyRunning: true, windowRunning: false, runningCount: 1 });
  });

  it('keeps the self buddy and never announces it', () => {
    const { model } = make();
    expect(model.snapshot()).toMatchObject([{ id: 'window:e:/repo/alpha', isSelf: true, displayName: 'Kiro @ alpha', status: 'away' }]);
    const ev = model.apply([rec.prompt(1_000_000, 's1', 'user', SELF)], false);
    expect(kinds(ev)).toEqual(['taskStarted']);
    expect(model.snapshot()[0]).toMatchObject({ isSelf: true, running: true, status: 'online' });
  });

  it('merges two sessions of one folder into one window buddy', () => {
    const { model } = make();
    model.apply([rec.prompt(1_000_000, 'a', 'user', OTHER), rec.prompt(1_000_100, 'b', 'user', OTHER)], false);
    expect(model.snapshot().filter((b) => !b.isSelf)).toHaveLength(1);
    expect(model.activity().runningCount).toBe(2);
  });
});

describe('CrewModel time rules', () => {
  it('resolves pending sessions to windows after 5 s and announces them', () => {
    const { model, advance } = make();
    model.apply([rec.start(1_000_000, 's1', OTHER)], false);
    expect(model.snapshot()).toHaveLength(1);
    advance(5000);
    expect(kinds(model.tick())).toEqual(['signedIn']);
    expect(model.snapshot()).toHaveLength(2);
  });

  it('starts a run from a tool event when the extension joined mid-run', () => {
    const { model } = make();
    model.apply([rec.tool(1_000_000, 's1', 'fs_write', undefined, OTHER)], false);
    expect(model.activity().anyRunning).toBe(true);
  });

  it('stops stale runs after 30 minutes without a summary', () => {
    const { model, advance } = make();
    model.apply([rec.prompt(1_000_000, 's1', 'user', OTHER)], false);
    advance(30 * 60_000);
    expect(kinds(model.tick())).not.toContain('summary');
    expect(model.activity().anyRunning).toBe(false);
  });

  it('ages buddies: away, offline, then dropped, and re-announces after a drop', () => {
    const { model, advance, now } = make();
    model.apply([rec.prompt(now(), 'w', 'user', OTHER), rec.stop(now() + 1, 'w', OTHER)], false);
    model.apply([rec.prompt(now(), 'sub', 'workflow', 'e:\\x'), rec.stop(now() + 1, 'sub', 'e:\\x')], false);
    const status = (id: string) => model.snapshot().find((b) => b.id === id)?.status;
    advance(6 * 60_000);
    expect(status('window:e:/repo/beta')).toBe('away');
    expect(status('session:sub')).toBe('offline');
    advance(25 * 60_000);
    expect(status('window:e:/repo/beta')).toBe('offline');
    expect(model.snapshot().some((b) => b.id === 'session:sub')).toBe(false);
    model.tick();
    advance(100 * 60_000);
    model.tick();
    expect(model.snapshot()).toHaveLength(1);
    const ev = model.apply([rec.prompt(now(), 'w2', 'user', OTHER)], false);
    expect(kinds(ev)).toContain('signedIn');
  });
});
