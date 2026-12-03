import { describe, expect, it } from 'vitest';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { signInTriggered } from '../src/app/useSignIn';
import { buildLoungeScript } from '../src/demo/lounge';
import { effectsFor } from '../src/state/effects';
import { reducer } from '../src/state/reducer';
import { initialState } from '../src/state/types';
import type { UiState } from '../src/state/types';
import { ORBIT, drawOrder, orbitFrame } from '../src/svg/orbit';
import { status, user } from './helpers';

const host = (s: UiState, m: HostToWebview): UiState => reducer(s, { kind: 'host', msg: m, at: 1000 });
const init = (demoActive: boolean): HostToWebview => ({
  type: 'init', version: '1', selfName: 'app', settings: { sound: true, notifyKiroFinished: true, demoMode: 'auto' }, demoActive,
});
const kinds = (s: UiState): string[] => s.toasts.map((t) => `${t.kind}:${t.name}`);

describe('system alerts', () => {
  it('greets the panel opening, live or demo, with the sign-in tune', () => {
    const fresh = initialState('webview');
    expect(kinds(host(fresh, init(false)))).toEqual(['signedIn:Kiro @ app']);
    expect(kinds(host(fresh, init(true)))).toEqual(['signedIn:Demo Crew']);
    expect(effectsFor(init(false), fresh, -Infinity, 0)).toEqual([{ sound: 'signIn' }]);
  });

  it('announces the demo starting only when it was off', () => {
    const live = host(initialState('webview'), init(false));
    const on: HostToWebview = { type: 'settings', settings: live.settings, demoActive: true };
    expect(kinds(host(live, on)).at(-1)).toBe('signedIn:Demo Crew');
    const demo = host(live, on);
    expect(host(demo, on).toasts).toHaveLength(demo.toasts.length);
  });

  it('says you are online when the status turns online, not on the first status', () => {
    let s = host(initialState('webview'), { type: 'status', status: { ...status(), effective: 'busy' } });
    expect(s.toasts).toHaveLength(0);
    s = host(s, { type: 'status', status: status() });
    expect(kinds(s)).toEqual(['online:@me']);
    expect(host(s, { type: 'status', status: status() }).toasts).toHaveLength(1);
  });

  it('announces a lounge arrival once, never yourself', () => {
    let s = host(initialState('webview'), { type: 'status', status: status() });
    const join: HostToWebview = { type: 'net/lobbyMember', user: user('rae'), joined: true };
    expect(effectsFor(join, s, -Infinity, 0)).toEqual([{ sound: 'signIn' }]);
    s = host(s, join);
    expect(kinds(s).at(-1)).toBe('joined:@rae');
    expect(effectsFor(join, s, -Infinity, 0)).toEqual([]);
    const self = host(s, { type: 'net/lobbyMember', user: user('me'), joined: true });
    expect(self.toasts).toHaveLength(s.toasts.length);
  });

  it('adds a finished card when every Kiro session is done', () => {
    const s = host(initialState('webview'), { type: 'crew/event', event: { kind: 'allFinished', at: 5 } });
    expect(s.toasts[0]).toMatchObject({ kind: 'finished', text: 'has finished its work' });
  });

  it('demo lounge has a guest who joins and leaves each loop', () => {
    const joins = buildLoungeScript(0, 1).filter((st) => st.msg.type === 'net/lobbyMember');
    expect(joins.map((st) => st.msg.type === 'net/lobbyMember' && st.msg.joined)).toEqual([true, false]);
  });
});

describe('sign-in triggers', () => {
  it('replays when leaving offline or when the relay connects', () => {
    expect(signInTriggered({ effective: 'offline', connection: 'disabled' }, { effective: 'busy', connection: 'disabled' })).toBe(true);
    expect(signInTriggered({ effective: 'busy', connection: 'connecting' }, { effective: 'busy', connection: 'connected' })).toBe(true);
    expect(signInTriggered({ effective: 'busy', connection: 'connected' }, { effective: 'online', connection: 'connected' })).toBe(false);
    expect(signInTriggered(null, { effective: 'online', connection: 'connected' })).toBe(false);
  });
});

describe('twin orbit', () => {
  it('keeps the twins half a turn apart and draws the far one first', () => {
    for (const t of [0, 200, 700, 1100]) {
      const [a, b] = orbitFrame(t);
      expect(a.x + b.x).toBeCloseTo(ORBIT.cx * 2);
      expect(a.depth).toBeCloseTo(-b.depth);
      const [far, near] = drawOrder([a, b]);
      expect(orbitFrame(t)[far].depth).toBeLessThanOrEqual(orbitFrame(t)[near].depth);
      expect(Math.max(a.scale, b.scale)).toBeLessThanOrEqual(1);
    }
    expect(orbitFrame(ORBIT.periodMs)[0].x).toBeCloseTo(orbitFrame(0)[0].x);
  });
});
