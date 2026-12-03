import { describe, expect, it } from 'vitest';
import { authMessage, parseClientFrame, parseServerFrame } from '../src';
import { chatMsg, presence } from './fixtures';

const b43 = 'A'.repeat(43);
const b86 = 'B'.repeat(86);
const hello = (auth: object) => ({ t: 'hello', v: 1, client: 'extension', auth, status: 'busy', pm: '', prefs: { searchable: false, allowNudges: false } });
const j = JSON.stringify;

const clientOk: object[] = [
  hello({ kind: 'key', handle: 'alice_1', publicKey: b43, signature: b86 }),
  hello({ kind: 'guest' }),
  { t: 'status', status: 'online', pm: 'x' },
  { t: 'prefs', searchable: true, allowNudges: true },
  { t: 'lobby_join' }, { t: 'lobby_leave' }, { t: 'ping' },
  { t: 'lobby_say', id: '1', text: 'hi' },
  { t: 'dm', id: '1', to: 'bob_22', text: 'hi' },
  { t: 'nudge', id: '1', to: 'bob_22' },
  { t: 'search', id: '1', query: 'bo' },
  { t: 'contact_add', id: '1', handle: 'bob_22' },
  { t: 'contact_respond', handle: 'bob_22', accept: false },
  { t: 'contact_remove', handle: 'bob_22' }, { t: 'block', handle: 'bob_22' }, { t: 'unblock', handle: 'bob_22' },
];
const clientBad: object[] = [
  { ...hello({ kind: 'guest' }), v: 2 },
  hello({ kind: 'key', handle: 'alice_1', publicKey: 'short', signature: b86 }),
  hello({ kind: 'admin' }),
  { t: 'status', status: 'offline', pm: '' },
  { t: 'prefs', searchable: 'y', allowNudges: true },
  { t: 'lobby_say', id: 'bad id', text: 'hi' },
  { t: 'lobby_say', id: '1', text: '' },
  { t: 'dm', id: '1', to: 'Bob!', text: 'hi' },
  { t: 'nudge', id: '1' },
  { t: 'search', id: '1', query: 'b' },
  { t: 'search', id: '1', query: 'Bo!' },
  { t: 'contact_respond', handle: 'bob_22' },
  { t: 'block', handle: 'x' },
  { t: 'unknown' },
];

describe('parseClientFrame', () => {
  it.each(clientOk)('accepts %j', (f) => {
    expect(parseClientFrame(j(f))).not.toBeNull();
  });
  it.each(clientBad)('rejects %j', (f) => {
    expect(parseClientFrame(j(f))).toBeNull();
  });
  it('rejects the spec example, bad json, and oversize frames', () => {
    expect(parseClientFrame('{"t":"dm","id":"1","to":"Bob!","text":"hi"}')).toBeNull();
    expect(parseClientFrame('nope')).toBeNull();
    expect(parseClientFrame('[]')).toBeNull();
    const big = j({ t: 'lobby_say', id: '1', text: 'x'.repeat(4097) });
    expect(parseClientFrame(big)).toBeNull();
    const padded = j({ t: 'ping' }) + ' '.repeat(4090);
    expect(parseClientFrame(padded)).toBeNull();
  });
  it('counts UTF-8 bytes, not characters', () => {
    const raw = j({ t: 'ping', pad: '\u00e9'.repeat(2050) });
    expect(raw.length).toBeLessThan(4096);
    expect(parseClientFrame(raw)).toBeNull();
  });
  it('does not copy unknown fields', () => {
    const f = parseClientFrame(j({ t: 'status', status: 'busy', pm: '', admin: true }));
    expect(f).toEqual({ t: 'status', status: 'busy', pm: '' });
  });
});

const serverOk: object[] = [
  { t: 'challenge', v: 1, nonce: b43 },
  { t: 'welcome', handle: 'alice_1', guest: false, serverTime: 1, contacts: [presence], requestsIn: [], blocked: [] },
  { t: 'hello_error', code: 'handle_taken' },
  { t: 'presence', user: presence },
  { t: 'contacts', contacts: [], requestsIn: ['bob_22'], blocked: [] },
  { t: 'contact_request', from: 'bob_22' },
  { t: 'lobby_state', members: [presence], backlog: [chatMsg] },
  { t: 'lobby_member', user: presence, joined: false },
  { t: 'lobby_msg', msg: chatMsg }, { t: 'dm_msg', msg: { ...chatMsg, to: 'bob_22' } },
  { t: 'nudge_in', from: 'bob_22', via: 'lobby' },
  { t: 'search_results', id: '1', results: [presence] },
  { t: 'ack', id: '1' },
  { t: 'error', id: null, code: 'cooldown', retryAfterMs: 1000 },
  { t: 'pong' },
];
const serverBad: object[] = [
  { t: 'challenge', v: 1, nonce: 'x' },
  { t: 'welcome', handle: 'alice_1', guest: false, serverTime: 1, contacts: [] },
  { t: 'hello_error', code: 'nope' },
  { t: 'presence', user: { ...presence, handle: 'X' } },
  { t: 'lobby_state', members: [], backlog: 'no' },
  { t: 'lobby_msg', msg: { ...chatMsg, id: 'bad id' } },
  { t: 'nudge_in', from: 'bob_22', via: 'dm' },
  { t: 'error', id: null, code: 'boom', retryAfterMs: null },
  { t: 'error', id: null, code: 'cooldown', retryAfterMs: -1 },
  { t: 'mystery' },
];

describe('parseServerFrame', () => {
  it.each(serverOk)('accepts %j', (f) => {
    expect(parseServerFrame(j(f))).not.toBeNull();
  });
  it.each(serverBad)('rejects %j', (f) => {
    expect(parseServerFrame(j(f))).toBeNull();
  });
  it('rejects bad json and frames over 256 KB', () => {
    expect(parseServerFrame('{')).toBeNull();
    expect(parseServerFrame(j({ t: 'pong' }) + ' '.repeat(262144))).toBeNull();
  });
});

describe('authMessage', () => {
  it('joins context, nonce and handle', () => {
    expect(authMessage('n', 'h')).toBe('klm-auth-v1:n:h');
  });
});