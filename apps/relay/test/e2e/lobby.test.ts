import type { RelayClientEvent } from '@kiro-live-messenger/net-client';
import { afterEach, describe, expect, it } from 'vitest';
import { Raw, signIn, startTestRelay, waitUntil } from './helpers';
import type { TestRelay } from './helpers';

let relay: TestRelay | undefined;
afterEach(async () => {
  await relay?.cleanup();
  relay = undefined;
});
const lobbyMsgs = (events: RelayClientEvent[]) => events.filter((e) => e.type === 'frame' && e.frame.t === 'lobby_msg');

describe('lobby chat', () => {
  it('delivers messages and honors blocks', async () => {
    relay = await startTestRelay();
    const [a, b, c] = [await signIn(relay.url, 'alice'), await signIn(relay.url, 'bobby'), await signIn(relay.url, 'carol')];
    for (const x of [a, b, c]) x.client.joinLobby();
    await c.waitFor((e) => e.type === 'frame' && e.frame.t === 'lobby_state');
    c.client.block('alice');
    await c.waitFor((e) => e.type === 'frame' && e.frame.t === 'contacts');
    expect(a.client.sayLobby('hello lounge')).toBe(true);
    await b.waitFor((e) => e.type === 'frame' && e.frame.t === 'lobby_msg');
    await a.waitFor((e) => e.type === 'frame' && e.frame.t === 'ack');
    expect(b.events.find((e) => e.type === 'frame' && e.frame.t === 'lobby_msg')).toMatchObject({ frame: { msg: { from: 'alice', text: 'hello lounge' } } });
    await new Promise((r) => setTimeout(r, 100));
    expect(lobbyMsgs(c.events)).toHaveLength(0);
    for (const x of [a, b, c]) x.client.disconnect();
  });

  it('refuses too long, code and rate limited text on the server', async () => {
    relay = await startTestRelay();
    const { raw } = await Raw.guest(relay.url);
    raw.send({ t: 'lobby_join' });
    await raw.waitFor('lobby_state');
    raw.send({ t: 'lobby_say', id: 'long', text: 'ab '.repeat(94) });
    raw.send({ t: 'lobby_say', id: 'code', text: '```js\nconst a = 1;\n```' });
    expect((await raw.waitFor('error', (f) => f['id'] === 'long'))['code']).toBe('too_long');
    expect((await raw.waitFor('error', (f) => f['id'] === 'code'))['code']).toBe('looks_like_code');
    for (let i = 0; i < 5; i++) raw.send({ t: 'lobby_say', id: `m${i}`, text: `hi ${i}` });
    const limited = await raw.waitFor('error', (f) => f['code'] === 'rate_limited');
    expect(limited['retryAfterMs']).toBeGreaterThan(0);
    raw.ws.close();
  });

  it('guests chat and nudge but get guest_forbidden elsewhere', async () => {
    relay = await startTestRelay();
    const g1 = await Raw.guest(relay.url);
    const g2 = await Raw.guest(relay.url);
    expect(g1.handle).toMatch(/^guest_[a-z0-9]{4}$/);
    for (const g of [g1, g2]) g.raw.send({ t: 'lobby_join' });
    await g2.raw.waitFor('lobby_state');
    g1.raw.send({ t: 'lobby_say', id: 'a1', text: 'hello' });
    await g2.raw.waitFor('lobby_msg');
    g1.raw.send({ t: 'nudge', id: 'n1', to: g2.handle });
    await g2.raw.waitFor('nudge_in', (f) => f['from'] === g1.handle);
    g1.raw.send({ t: 'dm', id: 'd1', to: g2.handle, text: 'hi' });
    g1.raw.send({ t: 'search', id: 's1', query: 'al' });
    g1.raw.send({ t: 'contact_add', id: 'c1', handle: 'alice' });
    for (const id of ['d1', 's1', 'c1']) expect((await g1.raw.waitFor('error', (f) => f['id'] === id))['code']).toBe('guest_forbidden');
    g1.raw.ws.close();
    g2.raw.ws.close();
  });
});

describe('nudges', () => {
  it('delivers once, then cooldown, and respects busy and nudge-off', async () => {
    relay = await startTestRelay();
    const a = await Raw.guest(relay.url);
    const open = await Raw.guest(relay.url);
    const busy = await Raw.guest(relay.url, { searchable: false, allowNudges: true }, 'busy');
    const off = await Raw.guest(relay.url, { searchable: false, allowNudges: false });
    for (const g of [a, open, busy, off]) g.raw.send({ t: 'lobby_join' });
    await off.raw.waitFor('lobby_state');
    await waitUntil(() => (a.raw.frames.filter((f) => f.t === 'lobby_member').length >= 3 ? true : undefined));
    a.raw.send({ t: 'nudge', id: 'n1', to: open.handle });
    await open.raw.waitFor('nudge_in');
    a.raw.send({ t: 'nudge', id: 'n2', to: open.handle });
    const cd = await a.raw.waitFor('error', (f) => f['id'] === 'n2');
    expect(cd['code']).toBe('cooldown');
    expect(cd['retryAfterMs']).toBeGreaterThan(0);
    a.raw.send({ t: 'nudge', id: 'n3', to: busy.handle });
    a.raw.send({ t: 'nudge', id: 'n4', to: off.handle });
    expect((await a.raw.waitFor('error', (f) => f['id'] === 'n3'))['code']).toBe('busy');
    expect((await a.raw.waitFor('error', (f) => f['id'] === 'n4'))['code']).toBe('nudges_disabled');
    for (const g of [a, open, busy, off]) g.raw.ws.close();
  });
});

describe('directory', () => {
  it('finds only searchable users', async () => {
    relay = await startTestRelay();
    const seen = await signIn(relay.url, 'findme', { prefs: { searchable: true, allowNudges: false } });
    const hidden = await signIn(relay.url, 'findhid', { prefs: { searchable: false, allowNudges: false } });
    const s = await signIn(relay.url, 'seeker');
    s.client.search('find');
    const res = await s.waitFor((e) => e.type === 'frame' && e.frame.t === 'search_results');
    const handles = res.type === 'frame' && res.frame.t === 'search_results' ? res.frame.results.map((r) => r.handle) : [];
    expect(handles).toEqual(['findme']);
    for (const c of [seen, hidden, s]) c.client.disconnect();
  });

  it('runs a contact request and direct message between mutual contacts', async () => {
    relay = await startTestRelay();
    const a = await signIn(relay.url, 'alice');
    const b = await signIn(relay.url, 'bobby');
    expect(a.client.addContact('bobby')).toBe(true);
    await b.waitFor((e) => e.type === 'frame' && e.frame.t === 'contact_request');
    expect(a.client.sendDm('bobby', 'too early')).toBe(true);
    await a.waitFor((e) => e.type === 'notice' && e.code === 'not_contact');
    b.client.respondContact('alice', true);
    await a.waitFor((e) => e.type === 'frame' && e.frame.t === 'contacts' && e.frame.contacts.length === 1);
    a.client.sendDm('bobby', 'hello bobby');
    await b.waitFor((e) => e.type === 'frame' && e.frame.t === 'dm_msg');
    a.client.disconnect();
    b.client.disconnect();
  });
});