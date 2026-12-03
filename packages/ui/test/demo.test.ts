import { describe, expect, it } from 'vitest';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { createDemoEngine } from '../src/demo/engine';
import { withDemo } from '../src/demo/withDemo';
import { buddy, fakePort, status } from './helpers';

function fakeClock() {
  let now = 0;
  const tasks: { at: number; fn: () => void; dead: boolean }[] = [];
  return {
    schedule(fn: () => void, ms: number) {
      const t = { at: now + ms, fn, dead: false };
      tasks.push(t);
      return () => void (t.dead = true);
    },
    now: () => now,
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = tasks.filter((t) => !t.dead && t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        next.dead = true;
        now = next.at;
        next.fn();
      }
      now = end;
    },
  };
}

const demoInit: HostToWebview = { type: 'init', version: '1', selfName: 'app', settings: { sound: true, notifyKiroFinished: true, demoMode: 'on' }, demoActive: true };

describe('demo engine', () => {
  it('emits sign-in, typing, nudge, summary and allFinished within one loop', () => {
    const clock = fakeClock();
    const engine = createDemoEngine(clock);
    const got: HostToWebview[] = [];
    engine.start((m) => got.push(m));
    clock.advance(59000);
    const kinds = got.flatMap((m) => (m.type === 'crew/event' ? [m.event.kind] : []));
    for (const k of ['signedIn', 'nudge', 'summary', 'allFinished', 'workflowActivity', 'taskStarted']) expect(kinds).toContain(k);
    const snaps = got.filter((m) => m.type === 'crew/snapshot');
    expect(snaps.some((m) => m.type === 'crew/snapshot' && m.buddies.some((b) => b.typing))).toBe(true);
    expect(snaps.some((m) => m.type === 'crew/snapshot' && m.buddies.filter((b) => b.kind === 'subagent').length === 2)).toBe(true);
    expect(snaps.some((m) => m.type === 'crew/snapshot' && m.buddies.filter((b) => b.kind === 'window').length >= 2)).toBe(true);
    expect(got.some((m) => m.type.startsWith('net/'))).toBe(false);
  });

  it('loops and stops', () => {
    const clock = fakeClock();
    const engine = createDemoEngine(clock);
    let n = 0;
    engine.start(() => n++);
    clock.advance(61000);
    const afterOne = n;
    clock.advance(60000);
    expect(n).toBeGreaterThan(afterOne);
    engine.stop();
    const stopped = n;
    clock.advance(120000);
    expect(n).toBe(stopped);
  });
});

describe('withDemo', () => {
  function setup() {
    const clock = fakeClock();
    const port = fakePort();
    const demo = withDemo(port, createDemoEngine(clock));
    const got: HostToWebview[] = [];
    demo.subscribe((m) => got.push(m));
    return { clock, port, demo, got };
  }

  it('drops real crew snapshots while demo is active and forwards them otherwise', () => {
    const { port, got, clock } = setup();
    const real: HostToWebview = { type: 'crew/snapshot', buddies: [buddy({ id: 'real' })], activity: { anyRunning: false, windowRunning: false, runningCount: 0 } };
    port.emit({ ...demoInit, demoActive: false });
    port.emit(real);
    expect(got).toContain(real);
    port.emit(demoInit);
    got.length = 0;
    port.emit(real);
    expect(got).not.toContain(real);
    clock.advance(3000);
    expect(got.some((m) => m.type === 'crew/snapshot')).toBe(true);
  });

  it('never touches the network: status, messages and posts pass straight through', () => {
    const { port, demo, got } = setup();
    port.emit(demoInit);
    const off = status({ enabled: false, handle: null, connection: 'disabled' });
    port.emit({ type: 'status', status: off });
    expect(got.filter((m) => m.type === 'status').pop()).toEqual({ type: 'status', status: off });
    demo.post({ type: 'net/optIn' });
    demo.post({ type: 'net/sendDm', to: 'bob', text: 'hello' });
    expect(port.posted).toEqual([{ type: 'net/optIn' }, { type: 'net/sendDm', to: 'bob', text: 'hello' }]);
  });

  it('leaves no trace when demo turns off: timers stop and the real crew comes back', () => {
    const { port, got, clock } = setup();
    const real: HostToWebview = { type: 'crew/snapshot', buddies: [buddy({ id: 'real' })], activity: { anyRunning: false, windowRunning: false, runningCount: 0 } };
    port.emit(demoInit);
    port.emit(real);
    clock.advance(9000);
    expect(got.some((m) => m.type === 'crew/snapshot' && m.buddies.some((b) => b.id.includes('demo')))).toBe(true);
    port.emit({ type: 'settings', settings: demoInit.type === 'init' ? demoInit.settings : ({} as never), demoActive: false });
    expect(got.at(-1)).toEqual(real);
    const after = got.length;
    clock.advance(120000);
    expect(got).toHaveLength(after);
  });
});
