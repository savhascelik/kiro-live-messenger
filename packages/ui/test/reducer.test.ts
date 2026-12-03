import { describe, expect, it } from 'vitest';
import type { HostToWebview, SummaryCard } from '@kiro-live-messenger/protocol';
import { reducer } from '../src/state/reducer';
import { initialState } from '../src/state/types';
import type { Action, UiAction, UiState } from '../src/state/types';
import { buddy, msg, status, user } from './helpers';

const host = (s: UiState, m: HostToWebview, at = 1000): UiState => reducer(s, { kind: 'host', msg: m, at } as Action);
const ui = (s: UiState, a: UiAction): UiState => reducer(s, { kind: 'ui', ui: a });
const fresh = (): UiState => initialState('webview');
const card = (n: number): SummaryCard => ({
  buddyId: `b${n}`,
  displayName: 'x',
  startedAt: 0,
  endedAt: 1,
  toolCounts: { write: 0, read: 0, shell: 0, web: 0, workflow: 0, other: 0 },
  toolTotal: 0,
  files: [],
  moreFiles: 0,
  tests: { pass: 0, fail: 0 },
});

describe('reduceHost', () => {
  it('handles init, setup, settings, snapshot and status', () => {
    let s = host(fresh(), { type: 'init', version: '1.0.0', selfName: 'app', settings: { sound: false, notifyKiroFinished: true, demoMode: 'on' }, demoActive: true });
    expect(s).toMatchObject({ ready: true, selfName: 'app', demoActive: true });
    s = host(s, { type: 'crew/snapshot', buddies: [buddy()], activity: { anyRunning: true, runningCount: 1 } });
    expect(s.crew.buddies).toHaveLength(1);
    s = host(s, { type: 'status', status: status() });
    expect(s.status?.network.handle).toBe('me');
  });

  it('adds toasts for sign-in and caps them at 3', () => {
    let s = fresh();
    for (let i = 0; i < 5; i++) s = host(s, { type: 'crew/event', event: { kind: 'signedIn', buddyId: `b${i}`, displayName: `N${i}` } });
    expect(s.toasts).toHaveLength(3);
    expect(s.toasts[2]).toMatchObject({ kind: 'signedIn', name: 'N4', text: 'has just signed in', seed: 'b4' });
  });

  it('keeps at most 5 summaries, newest first, and tracks finished state', () => {
    let s = fresh();
    for (let i = 0; i < 7; i++) s = host(s, { type: 'crew/event', event: { kind: 'summary', summary: card(i) } });
    expect(s.summaries).toHaveLength(5);
    expect(s.summaries[0]?.buddyId).toBe('b6');
    s = host(s, { type: 'crew/event', event: { kind: 'allFinished', at: 5 } });
    expect(s.finishedAt).toBe(5);
    s = host(s, { type: 'crew/event', event: { kind: 'taskStarted', buddyId: 'b', displayName: 'n' } });
    expect(s.finishedAt).toBeNull();
  });

  it('caps lobby at 200 and each DM at 100', () => {
    let s = fresh();
    for (let i = 0; i < 230; i++) s = host(s, { type: 'net/message', channel: 'lobby', own: false, msg: msg(`m${i}`, 'a', null) });
    expect(s.net.lobby.messages).toHaveLength(200);
    expect(s.net.lobby.messages[199]?.id).toBe('m229');
    for (let i = 0; i < 120; i++) s = host(s, { type: 'net/message', channel: 'dm', own: false, msg: msg(`d${i}`, 'bob', 'me') });
    expect(s.net.dms.bob).toHaveLength(100);
  });

  it('files DMs under the peer and counts unread unless the chat is open', () => {
    let s = host(fresh(), { type: 'net/message', channel: 'dm', own: false, msg: msg('1', 'bob', 'me') });
    expect(s.net.unread.bob).toBe(1);
    s = host(s, { type: 'net/message', channel: 'dm', own: true, msg: msg('2', 'me', 'bob') });
    expect(s.net.dms.bob).toHaveLength(2);
    expect(s.net.unread.bob).toBe(1);
    s = ui(s, { type: 'openChat', chat: 'bob' });
    expect(s.net.unread.bob).toBeUndefined();
    s = host(s, { type: 'net/message', channel: 'dm', own: false, msg: msg('3', 'bob', 'me') });
    expect(s.net.unread.bob).toBeUndefined();
  });

  it('counts lounge unread while another tab is open and clears it on the tab', () => {
    let s = host(fresh(), { type: 'net/message', channel: 'lobby', own: false, msg: msg('1', 'a', null) });
    expect(s.net.unread.lounge).toBe(1);
    s = ui(s, { type: 'tab', tab: 'lounge' });
    expect(s.net.unread.lounge).toBeUndefined();
  });

  it('updates presence in contacts and lobby, and tracks lobby members', () => {
    let s = host(fresh(), { type: 'net/contacts', contacts: [user('bob')], requestsIn: [], blocked: [] });
    s = host(s, { type: 'net/lobby', members: [user('bob')], backlog: [] });
    s = host(s, { type: 'net/presence', user: user('bob', { status: 'busy' }) });
    expect(s.net.contacts[0]?.status).toBe('busy');
    expect(s.net.lobby.members[0]?.status).toBe('busy');
    s = host(s, { type: 'net/lobbyMember', user: user('amy'), joined: true });
    expect(s.net.lobby.members).toHaveLength(2);
    s = host(s, { type: 'net/lobbyMember', user: user('amy'), joined: false });
    expect(s.net.lobby.members).toHaveLength(1);
  });

  it('turns notices into sentences and handles contact requests and search', () => {
    let s = host(fresh(), { type: 'net/notice', level: 'error', code: 'cooldown', retryAfterMs: 12500 }, 77);
    expect(s.notice).toEqual({ text: 'You can nudge them again in 13 s.', level: 'error', at: 77 });
    s = host(s, { type: 'net/contactRequest', from: 'zed' });
    s = host(s, { type: 'net/contactRequest', from: 'zed' });
    expect(s.net.requestsIn).toEqual(['zed']);
    s = host(s, { type: 'net/searchResults', query: 'ze', results: [user('zed')] });
    expect(s.net.search.results).toHaveLength(1);
    expect(ui(s, { type: 'clearNotice' }).notice).toBeNull();
  });
});

describe('reduceUi', () => {
  it('toggles the menu and dismisses summaries and toasts', () => {
    let s = host(fresh(), { type: 'crew/event', event: { kind: 'summary', summary: card(1) } });
    s = host(s, { type: 'crew/event', event: { kind: 'signedIn', buddyId: 'x', displayName: 'X' } });
    expect(ui(s, { type: 'menu', open: true }).view.menuOpen).toBe(true);
    expect(ui(s, { type: 'dismissSummary', index: 0 }).summaries).toHaveLength(0);
    expect(ui(s, { type: 'dismissToast', id: s.toasts[0]?.id ?? -1 }).toasts).toHaveLength(0);
  });
});
