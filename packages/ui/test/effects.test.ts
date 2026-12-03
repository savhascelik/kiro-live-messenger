import { describe, expect, it } from 'vitest';
import type { HostToWebview, NoticeCode } from '@kiro-live-messenger/protocol';
import { effectsFor, shakes } from '../src/state/effects';
import { noticeText } from '../src/state/notices';
import { initialState } from '../src/state/types';
import { msg } from './helpers';

const state = initialState('webview');
const quiet = { ...state, settings: { ...state.settings, sound: false } };
const nudge: HostToWebview = { type: 'crew/event', event: { kind: 'nudge', buddyId: 'b', displayName: 'n', reason: 'testFailed' } };

describe('effectsFor', () => {
  it('maps events to sounds', () => {
    expect(effectsFor({ type: 'crew/event', event: { kind: 'signedIn', buddyId: 'b', displayName: 'n' } }, state, -Infinity, 0)).toEqual([{ sound: 'signIn' }]);
    expect(effectsFor({ type: 'crew/event', event: { kind: 'allFinished', at: 1 } }, state, -Infinity, 0)).toEqual([{ sound: 'finished' }]);
    expect(effectsFor({ type: 'net/message', channel: 'lobby', own: false, msg: msg('1', 'a', null) }, state, -Infinity, 0)).toEqual([{ sound: 'message' }]);
    expect(effectsFor({ type: 'net/message', channel: 'lobby', own: true, msg: msg('1', 'a', null) }, state, -Infinity, 0)).toEqual([]);
  });

  it('shakes at most once per 10 s', () => {
    const first = effectsFor(nudge, state, -Infinity, 1000);
    expect(shakes(first)).toBe(true);
    expect(first).toContainEqual({ sound: 'nudge' });
    expect(effectsFor({ type: 'net/nudge', from: 'bob' }, state, 1000, 4000)).toEqual([]);
    expect(shakes(effectsFor({ type: 'net/nudge', from: 'bob' }, state, 1000, 11000))).toBe(true);
  });

  it('suppresses sounds but keeps the shake when sound is off', () => {
    expect(effectsFor({ type: 'crew/event', event: { kind: 'allFinished', at: 1 } }, quiet, -Infinity, 0)).toEqual([]);
    expect(effectsFor(nudge, quiet, -Infinity, 0)).toEqual([{ shake: true }]);
  });
});

describe('noticeText', () => {
  it('has a sentence for every code', () => {
    const codes: NoticeCode[] = ['cooldown', 'rate_limited', 'guest_forbidden', 'delivered', 'handle_taken', 'connection_lost', 'network_disabled', 'installed'];
    for (const c of codes) expect(noticeText(c, 2000).length).toBeGreaterThan(5);
    expect(noticeText('rate_limited', 2500)).toContain('3 s');
  });
});
