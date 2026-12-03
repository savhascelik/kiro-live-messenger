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
    expect(got.some((m) => m.type === 'net/message')).toBe(true);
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
    const real: HostToWebview = { type: 'crew/snapshot', buddies: [buddy({ id: 'real' })], activity: { anyRunning: false, runningCount: 0 } };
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

  it('simulates the lounge locally and sends nothing to the host', () => {
    const { port, demo, got, clock } = setup();
    port.emit(demoInit);
    port.emit({ type: 'status', status: status({ enabled: false, handle: null, connection: 'disabled' }) });
    clock.advance(100);
    const fake = got.filter((m) => m.type === 'status').pop();
    expect(fake?.type === 'status' && fake.status.network.handle).toBe('you (demo)');
    demo.post({ type: 'net/sendLobby', text: 'hello' });
    demo.post({ type: 'net/nudge', to: 'pixel_pam' });
    expect(port.posted).toEqual([]);
    expect(got.some((m) => m.type === 'net/message' && m.own)).toBe(true);
    clock.advance(2100);
    expect(got.some((m) => m.type === 'net/message' && !m.own && m.msg.text === 'ha, same here')).toBe(true);
    expect(got.some((m) => m.type === 'net/nudge')).toBe(true);
    expect(got.some((m) => m.type === 'net/notice' && m.code === 'delivered')).toBe(true);
  });

  it('passes opt-in through and uses the real status once the network is on', () => {
    const { port, demo, got } = setup();
    port.emit(demoInit);
    demo.post({ type: 'net/optIn' });
    expect(port.posted).toEqual([{ type: 'net/optIn' }]);
    const real = status({ handle: 'real_me' });
    port.emit({ type: 'status', status: real });
    expect(got.filter((m) => m.type === 'status').pop()).toEqual({ type: 'status', status: real });
    demo.post({ type: 'net/sendLobby', text: 'hello' });
    expect(port.posted).toContainEqual({ type: 'net/sendLobby', text: 'hello' });
  });
});
