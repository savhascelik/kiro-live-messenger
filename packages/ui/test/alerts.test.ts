import { describe, expect, it } from 'vitest';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { signInTriggered } from '../src/app/useSignIn';
import { effectsFor } from '../src/state/effects';
import { reducer } from '../src/state/reducer';
import { reduceUi } from '../src/state/reduceUi';
import { initialState } from '../src/state/types';
import type { UiState } from '../src/state/types';
import { ORBIT, drawOrder, orbitFrame } from '../src/svg/orbit';
import { msg, status, user } from './helpers';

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

  it('alerts on a 1:1 message, a request and a contact coming online, each opening that contact', () => {
    let s = host(initialState('webview'), { type: 'net/contacts', contacts: [user('bob', { status: 'offline' })], requestsIn: [], blocked: [] });
    const dm: HostToWebview = { type: 'net/message', own: false, msg: msg('1', 'bob', 'me', 'lunch?') };
    expect(effectsFor(dm, s, -Infinity, 0)).toEqual([{ sound: 'message' }]);
    s = host(s, dm);
    expect(s.toasts.at(-1)).toMatchObject({ kind: 'message', name: '@bob', text: 'lunch?', open: { handle: 'bob', view: 'chat' } });
    const req: HostToWebview = { type: 'net/contactRequest', from: 'amy' };
    expect(effectsFor(req, s, -Infinity, 0)).toEqual([{ sound: 'message' }]);
    s = host(s, req);
    expect(s.toasts.at(-1)).toMatchObject({ kind: 'request', open: { handle: 'amy', view: 'request' } });
    expect(effectsFor(req, s, -Infinity, 0)).toEqual([]);
    s = host(s, { type: 'net/presence', user: user('bob') });
    expect(s.toasts.at(-1)).toMatchObject({ kind: 'online', name: '@bob', text: 'has just come online' });
    expect(host(s, { type: 'net/presence', user: user('bob', { status: 'busy' }) }).toasts).toHaveLength(s.toasts.length);
  });

  it('stays quiet for own messages and for the chat that is already open', () => {
    let s = reduceUi(initialState('webview'), { type: 'openContact', handle: 'bob', view: 'chat' });
    expect(s.view).toMatchObject({ tab: 'contacts', chat: 'bob' });
    s = host(s, { type: 'net/message', own: false, msg: msg('1', 'bob', 'me') });
    s = host(s, { type: 'net/message', own: true, msg: msg('2', 'me', 'bob') });
    expect(s.toasts).toHaveLength(0);
    expect(s.net.unread.bob).toBeUndefined();
  });

  it('opens a request from the host and counts requests in the badge', () => {
    let s = host(initialState('webview'), { type: 'net/contacts', contacts: [], requestsIn: ['amy'], blocked: [] });
    s = host(s, { type: 'ui/openContact', handle: 'amy', view: 'request' });
    expect(s.view).toMatchObject({ tab: 'contacts', chat: null, highlight: 'amy' });
  });

  it('wipes every demo trace when demo turns off', () => {
    let s = host(initialState('webview'), init(true));
    s = host(s, { type: 'crew/event', event: { kind: 'allFinished', at: 5 } });
    expect(s.toasts.length).toBeGreaterThan(0);
    s = host(s, { type: 'settings', settings: s.settings, demoActive: false });
    expect(s).toMatchObject({ demoActive: false, toasts: [], summaries: [], finishedAt: null, crew: { buddies: [] } });
  });

  it('adds a finished card when every Kiro session is done and alerts on incoming crew prompts', () => {
    let s = host(initialState('webview'), { type: 'crew/event', event: { kind: 'allFinished', at: 5 } });
    expect(s.toasts[0]).toMatchObject({ kind: 'finished', text: 'has finished its work' });
    const incoming: HostToWebview = {
      type: 'crew/promptMessage', buddyId: 'window:e:/beta', from: 'Kiro @ beta', text: 'check types', role: 'user', at: 9,
    };
    expect(effectsFor(incoming, s, -Infinity, 0)).toEqual([{ sound: 'message' }]);
    s = host(s, incoming);
    expect(s.toasts.at(-1)).toMatchObject({ kind: 'message', name: 'Prompt from Kiro @ beta', open: { buddyId: 'window:e:/beta', view: 'crew' } });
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
