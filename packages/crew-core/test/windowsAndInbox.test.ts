import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CrewModel, InboxTailer, WINDOW_STALE_MS, WindowRegistry, appendInboxEntry, inboxFileFor, messengerPaths } from '../src';
import type { InboxEntry } from '../src';
import { cleanup, tempHome } from './helpers';

let home: string;
beforeEach(() => {
  home = tempHome();
});
afterEach(() => cleanup(home));

describe('WindowRegistry & CrewModel open-window presence', () => {
  it('registers multiple open Kiro windows immediately with status online, prunes stale >25s, and cleans up on dispose', () => {
    let now = 100_000;
    const { windowsDir } = messengerPaths(home);
    const regA = new WindowRegistry({ windowsDir, cwd: 'E:\\work\\alpha', name: 'alpha', now: () => now, id: 'win-a', heartbeatMs: 0 });
    const regB = new WindowRegistry({ windowsDir, cwd: 'E:\\work\\beta', name: 'beta', now: () => now, id: 'win-b', heartbeatMs: 0 });
    const regC = new WindowRegistry({ windowsDir, cwd: 'E:\\work\\gamma', name: 'gamma', now: () => now, id: 'win-c', heartbeatMs: 0 });
    regA.start();
    regB.start();
    regC.start();

    const model = new CrewModel({ now: () => now, selfCwd: 'E:\\work\\alpha', selfName: 'alpha' });
    const events = model.setOpenWindows(regA.read());
    expect(events.map((e) => e.kind)).toEqual(['signedIn', 'signedIn']);
    const buddies = model.snapshot();
    expect(buddies.map((b) => [b.id, b.status, b.isSelf])).toEqual([
      ['window:e:/work/alpha', 'online', true],
      ['window:e:/work/beta', 'online', false],
      ['window:e:/work/gamma', 'online', false],
    ]);
    expect(model.cwdForBuddy('window:e:/work/beta')).toBe('E:\\work\\beta');

    // Window B closes cleanly -> file deleted immediately.
    regB.dispose();
    model.setOpenWindows(regA.read());
    expect(model.snapshot().map((b) => b.id)).toEqual(['window:e:/work/alpha', 'window:e:/work/gamma']);

    // Window C stops heartbeating for >25s while Window A refreshes -> C is pruned.
    now += WINDOW_STALE_MS + 1000;
    regA.heartbeat();
    model.setOpenWindows(regA.read());
    expect(model.snapshot().map((b) => b.id)).toEqual(['window:e:/work/alpha']);
    regA.dispose();
    regC.dispose();
  });
});

describe('InboxTailer & appendInboxEntry', () => {
  it('tails prompts and acks across windows, redacts secrets on disk, and skips pre-existing lines', () => {
    const { inboxDir } = messengerPaths(home);
    appendInboxEntry(inboxDir, 'e:/work/beta', {
      id: 'old-1', kind: 'prompt', fromCwdKey: 'e:/work/alpha', fromName: 'Kiro @ alpha', text: 'stale prompt', at: 1,
    });
    const received: InboxEntry[] = [];
    const tailer = new InboxTailer(inboxDir, 'e:/work/beta', (e) => received.push(e));
    tailer.start();
    tailer.poll();
    expect(received).toEqual([]);

    appendInboxEntry(inboxDir, 'e:/work/beta', {
      id: 'p-1',
      kind: 'prompt',
      fromCwdKey: 'e:/work/alpha',
      fromName: 'Kiro @ alpha',
      text: 'check key sk-1234567890abcdefghijklmnop please',
      at: 2,
    });
    tailer.poll();
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ id: 'p-1', kind: 'prompt', fromName: 'Kiro @ alpha' });
    const rawDisk = fs.readFileSync(inboxFileFor(inboxDir, 'e:/work/beta'), 'utf8');
    expect(rawDisk).not.toContain('sk-1234567890abcdefghijklmnop');
  });
});
