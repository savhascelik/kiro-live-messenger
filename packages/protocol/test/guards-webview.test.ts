import { describe, expect, it } from 'vitest';
import { isHostToWebview, isWebviewToHost } from '../src';
import { buddy, chatMsg, presence, settings, setup, status, summary } from './fixtures';

const long = 'x'.repeat(2000);
const host: [string, object, object][] = [
  ['init', { type: 'init', version: '1.0.0', selfName: 'Me', settings, demoActive: false }, { type: 'init', version: '1.0.0', selfName: 'Me', settings: { ...settings, demoMode: 'x' }, demoActive: false }],
  ['setup', { type: 'setup', setup }, { type: 'setup', setup: { ...setup, install: 'weird' } }],
  ['settings', { type: 'settings', settings, demoActive: true }, { type: 'settings', settings }],
  ['crew/snapshot', { type: 'crew/snapshot', buddies: [buddy], activity: { anyRunning: true, windowRunning: true, runningCount: 1 } }, { type: 'crew/snapshot', buddies: [{ ...buddy, kind: 'ghost' }], activity: { anyRunning: true, windowRunning: true, runningCount: 1 } }],
  ['crew/event', { type: 'crew/event', event: { kind: 'summary', summary } }, { type: 'crew/event', event: { kind: 'nudge', buddyId: 'a', displayName: 'b', reason: 'other' } }],
  ['crew/promptMessage', { type: 'crew/promptMessage', buddyId: 'window:e:/repo', from: 'Kiro @ repo', text: 'run tests', role: 'user', at: 1 }, { type: 'crew/promptMessage', buddyId: '', from: 'x', text: 'y', role: 'user', at: 1 }],
  ['status', { type: 'status', status }, { type: 'status', status: { ...status, mode: 'dnd' } }],
  ['net/contacts', { type: 'net/contacts', contacts: [presence], requestsIn: ['bob_22'], blocked: [] }, { type: 'net/contacts', contacts: [presence], requestsIn: ['Bob!'], blocked: [] }],
  ['net/directory', { type: 'net/directory', users: [presence] }, { type: 'net/directory', users: Array.from({ length: 41 }, () => presence) }],
  ['net/presence', { type: 'net/presence', user: presence }, { type: 'net/presence', user: { ...presence, status: 'away' } }],
  ['net/message', { type: 'net/message', msg: chatMsg, own: false }, { type: 'net/message', msg: { ...chatMsg, to: null }, own: false }],
  ['ui/openContact', { type: 'ui/openContact', handle: 'bob_22', view: 'chat' }, { type: 'ui/openContact', handle: 'bob_22', view: 'lounge' }],
  ['ui/panelShown', { type: 'ui/panelShown' }, { type: 'ui/panelShowned' }],
  ['net/lobby', { type: 'net/message', msg: chatMsg, own: false }, { type: 'net/lobby', members: [presence], backlog: [chatMsg] }],
  ['net/nudge', { type: 'net/nudge', from: 'alice_1' }, { type: 'net/nudge', from: 'A' }],
  ['net/contactRequest', { type: 'net/contactRequest', from: 'alice_1' }, { type: 'net/contactRequest' }],
  ['net/searchResults', { type: 'net/searchResults', query: 'al', results: [presence] }, { type: 'net/searchResults', query: long, results: [] }],
  ['net/notice', { type: 'net/notice', level: 'info', code: 'delivered', retryAfterMs: null }, { type: 'net/notice', level: 'fatal', code: 'delivered', retryAfterMs: null }],
];

describe('isHostToWebview', () => {
  it.each(host)('%s accepted and rejected samples', (_n, ok, bad) => {
    expect(isHostToWebview(ok)).toBe(true);
    expect(isHostToWebview(bad)).toBe(false);
  });
  it('rejects junk without throwing', () => {
    for (const v of [null, undefined, 5, 'x', [], {}, { type: 'nope' }, { type: '__proto__' }, JSON.parse('{"__proto__":{"type":"init"}}')]) {
      expect(isHostToWebview(v)).toBe(false);
    }
  });
});

const wv: [object, object][] = [
  [{ type: 'ready' }, { type: 'ready2' }],
  [{ type: 'status/setMode', mode: 'busy' }, { type: 'status/setMode', mode: 'dnd' }],
  [{ type: 'net/claimHandle', handle: '@alice' }, { type: 'net/claimHandle', handle: 'x'.repeat(33) }],
  [{ type: 'net/signIn', handle: '@alice', searchable: true, allowNudges: true }, { type: 'net/signIn', handle: '', searchable: true, allowNudges: true }],
  [{ type: 'crew/sendPrompt', targetBuddyId: 'window:e:/repo', text: 'fix lint', mode: 'chat' }, { type: 'crew/sendPrompt', targetBuddyId: 'window:e:/repo', text: 'x'.repeat(1001), mode: 'chat' }],
  [{ type: 'crew/simulatePrompt' }, { type: 'crew/sendPrompt', targetBuddyId: 'window:e:/repo', text: 'hi', mode: 'exec' }],
  [{ type: 'net/setPrefs', searchable: true, allowNudges: false }, { type: 'net/setPrefs', searchable: 1, allowNudges: false }],
  [{ type: 'net/setPersonalMessage', text: 'hi' }, { type: 'net/setPersonalMessage', text: 'x'.repeat(161) }],
  [{ type: 'net/sendDm', to: 'bob_22', text: 'hi' }, { type: 'net/sendLobby', text: 'hi' }],
  [{ type: 'net/sendDm', to: 'bob_22', text: 'hi' }, { type: 'net/sendDm', to: 'B', text: 'hi' }],
  [{ type: 'net/nudge', to: 'bob_22' }, { type: 'net/nudge' }],
  [{ type: 'net/search', query: 'al' }, { type: 'net/search', query: long }],
  [{ type: 'net/contactAdd', handle: 'bob_22' }, { type: 'net/contactAdd', handle: 'bob!' }],
  [{ type: 'net/contactRespond', handle: 'bob_22', accept: true }, { type: 'net/contactRespond', handle: 'bob_22' }],
  [{ type: 'net/block', handle: 'bob_22' }, { type: 'net/block', handle: '' }],
  [{ type: 'settings/set', key: 'sound', value: false }, { type: 'settings/set', key: 'volume', value: false }],
  [{ type: 'settings/setDemo', value: 'on' }, { type: 'settings/setDemo', value: 'maybe' }],
  [{ type: 'openExternal', target: 'homepage' }, { type: 'openExternal', target: 'https://evil.example' }],
  [{ type: 'setup/install' }, { type: 'setup/install2' }],
];

describe('isWebviewToHost', () => {
  it.each(wv)('accepts %j and rejects the bad sample', (ok, bad) => {
    expect(isWebviewToHost(ok)).toBe(true);
    expect(isWebviewToHost(bad)).toBe(false);
  });
  it('accepts every no-payload message', () => {
    for (const type of ['net/optIn', 'setup/remove', 'setup/update', 'openSettings']) {
      expect(isWebviewToHost({ type })).toBe(true);
    }
  });
  it('rejects junk without throwing', () => {
    for (const v of [null, 3, 'ready', [], { type: 5 }]) {
      expect(isWebviewToHost(v)).toBe(false);
    }
  });
});