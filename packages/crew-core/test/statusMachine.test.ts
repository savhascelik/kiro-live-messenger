import { describe, expect, it } from 'vitest';
import { StatusMachine } from '../src/status/statusMachine';

const running = (n: number) => ({ anyRunning: n > 0, windowRunning: n > 0, runningCount: n });

function make(mode: 'auto' | 'online' | 'busy' | 'offline' = 'auto') {
  let t = 1000;
  const m = new StatusMachine({ now: () => t, mode });
  return { m, advance: (ms: number) => (t += ms) };
}

describe('StatusMachine', () => {
  it('starts busy in auto mode', () => {
    expect(make().m.tick()).toEqual({ effective: 'busy', changed: false, allFinished: false });
  });

  it('stays online until both sessions stop, then emits allFinished once after 3 s', () => {
    const { m, advance } = make();
    expect(m.update(running(2))).toMatchObject({ effective: 'online', changed: true });
    expect(m.update(running(1)).effective).toBe('online');
    expect(m.update(running(0))).toMatchObject({ effective: 'online', allFinished: false });
    advance(2900);
    expect(m.tick()).toMatchObject({ effective: 'online', allFinished: false });
    advance(200);
    expect(m.tick()).toEqual({ effective: 'busy', changed: true, allFinished: true });
    advance(5000);
    expect(m.tick()).toMatchObject({ effective: 'busy', allFinished: false });
    expect(m.update(running(0)).allFinished).toBe(false);
  });

  it('cancels the finish when a session starts within the grace period', () => {
    const { m, advance } = make();
    m.update(running(1));
    m.update(running(0));
    advance(2000);
    m.update(running(1));
    advance(5000);
    expect(m.tick()).toMatchObject({ effective: 'online', allFinished: false });
  });

  it('reports the manual mode regardless of activity', () => {
    const { m } = make('busy');
    expect(m.update(running(1)).effective).toBe('busy');
    expect(m.setMode('offline')).toMatchObject({ effective: 'offline', changed: true });
    expect(m.setMode('online').effective).toBe('online');
    expect(m.setMode('auto')).toMatchObject({ effective: 'online' });
  });

  it('latches on a replay that finds running sessions without emitting allFinished', () => {
    const { m } = make();
    expect(m.update(running(1))).toMatchObject({ effective: 'online', allFinished: false });
  });

  it('still emits allFinished in a manual mode', () => {
    const { m, advance } = make('online');
    m.update(running(1));
    m.update(running(0));
    advance(3000);
    expect(m.tick()).toMatchObject({ effective: 'online', allFinished: true });
  });
});
