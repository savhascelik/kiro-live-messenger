import { describe, expect, it } from 'vitest';
import { isHostToWebview, serverFrameToWebview, type ServerFrame } from '../src';
import { chatMsg, presence } from './fixtures';

const ctx = { selfHandle: 'alice_1', searchQuery: (id: string) => `q-${id}` };
const cases: [ServerFrame, string | null][] = [
  [{ t: 'welcome', handle: 'alice_1', guest: false, serverTime: 1, contacts: [presence], requestsIn: [], blocked: [] }, 'net/contacts'],
  [{ t: 'contacts', contacts: [], requestsIn: [], blocked: [] }, 'net/contacts'],
  [{ t: 'presence', user: presence }, 'net/presence'],
  [{ t: 'contact_request', from: 'bob_22' }, 'net/contactRequest'],
  [{ t: 'lobby_state', members: [], backlog: [] }, 'net/lobby'],
  [{ t: 'lobby_member', user: presence, joined: true }, 'net/lobbyMember'],
  [{ t: 'lobby_msg', msg: chatMsg }, 'net/message'],
  [{ t: 'dm_msg', msg: { ...chatMsg, from: 'bob_22', to: 'alice_1' } }, 'net/message'],
  [{ t: 'nudge_in', from: 'bob_22', via: 'contact' }, 'net/nudge'],
  [{ t: 'search_results', id: '7', results: [] }, 'net/searchResults'],
  [{ t: 'error', id: null, code: 'cooldown', retryAfterMs: 5 }, 'net/notice'],
  [{ t: 'challenge', v: 1, nonce: 'A'.repeat(43) }, null],
  [{ t: 'hello_error', code: 'bad_version' }, null],
  [{ t: 'ack', id: '1' }, null],
  [{ t: 'pong' }, null],
];

describe('serverFrameToWebview', () => {
  it.each(cases)('maps %j', (frame, type) => {
    const out = serverFrameToWebview(frame, ctx);
    expect(out.map((m) => m.type)).toEqual(type ? [type] : []);
    for (const m of out) expect(isHostToWebview(m)).toBe(true);
  });
  it('sets own, channel and query', () => {
    expect(serverFrameToWebview({ t: 'lobby_msg', msg: chatMsg }, ctx)[0]).toMatchObject({ channel: 'lobby', own: true });
    expect(serverFrameToWebview({ t: 'dm_msg', msg: { ...chatMsg, from: 'bob_22' } }, ctx)[0]).toMatchObject({ channel: 'dm', own: false });
    expect(serverFrameToWebview({ t: 'search_results', id: '7', results: [] }, ctx)[0]).toMatchObject({ query: 'q-7' });
  });
});