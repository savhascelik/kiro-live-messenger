import { describe, expect, it } from 'vitest';
import { LEADER_STALE_MS, WindowLeader } from '../src/net/windowLeader';
import { useTempHome } from './helpers';

const t = useTempHome();

describe('WindowLeader', () => {
  it('elects a single leader across multiple windows and follows focus changes', () => {
    let now = 10_000;
    let focusA = true;
    let focusB = false;
    const winA = new WindowLeader({ homeDir: t.home(), focused: () => focusA, now: () => now, id: 'win-a', heartbeatMs: 0 });
    const winB = new WindowLeader({ homeDir: t.home(), focused: () => focusB, now: () => now, id: 'win-b', heartbeatMs: 0 });
    winA.init();
    winB.init();
    expect(winA.isLeader()).toBe(true);
    expect(winB.isLeader()).toBe(false);

    // User switches to a browser: both Kiro windows unfocused, winA stays sole leader.
    focusA = false;
    expect(winA.isLeader()).toBe(true);
    expect(winB.isLeader()).toBe(false);

    // User clicks into Window B: leadership transfers immediately to winB.
    focusB = true;
    winB.onFocusChange(true);
    expect(winB.isLeader()).toBe(true);
    expect(winA.isLeader()).toBe(false);

    // Both unfocused again: winB remains sole leader.
    focusB = false;
    expect(winB.isLeader()).toBe(true);
    expect(winA.isLeader()).toBe(false);

    // Stale lock (>60s without heartbeat) lets another surviving window take over.
    now += LEADER_STALE_MS + 1;
    expect(winA.isLeader()).toBe(true);

    winA.dispose();
    winB.dispose();
  });
});
