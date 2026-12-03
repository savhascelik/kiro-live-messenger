import { describe, expect, it } from 'vitest';
import { RelayClient } from '../src/client';
import type { ConnectParams, RelayClientEvent } from '../src/client';
import { FakeClock, FakeSocket, MemoryIdentityStore } from './fakes';

const NONCE = 'A'.repeat(43);
const PARAMS: ConnectParams = { handle: 'alice', status: 'online', pm: '', prefs: { searchable: false, allowNudges: false } };
const WELCOME = { t: 'welcome', handle: 'alice', guest: false, serverTime: 1, contacts: [], requestsIn: [], blocked: [] };

function setup(url = 'wss://livemessenger.flownie.com/ws') {
  const clock = new FakeClock();
  const sockets: FakeSocket[] = [];
  const store = new MemoryIdentityStore();
  const events: RelayClientEvent[] = [];
  const client = new RelayClient({
    url, version: '1.0.0', identityStore: store, now: clock.now, random: () => 1,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    createSocket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
  });
  client.on((e) => events.push(e));
  const states = () => events.filter((e) => e.type === 'state').map((e) => (e.type === 'state' ? e.state : ''));
  return { clock, sockets, store, events, client, states };
}
async function online(ctx: ReturnType<typeof setup>) {
  await ctx.client.connect(PARAMS);
  const s = ctx.sockets[ctx.sockets.length - 1]!;
  s.receive({ t: 'challenge', v: 1, nonce: NONCE });
  s.receive(WELCOME);
  return s;
}

describe('RelayClient', () => {
  it('refuses an insecure url without opening a socket', async () => {
    const c = setup('ws://example.com/ws');
    await c.client.connect(PARAMS);
    expect(c.sockets).toHaveLength(0);
    expect(c.events.at(-1)).toMatchObject({ type: 'state', state: 'error', lastError: 'invalid_server_url' });
  });

  it('signs the challenge, sends hello and saves the handle', async () => {
    const c = setup();
    const s = await online(c);
    const hello = s.sent[0] as { t: string; auth: { handle: string; publicKey: string } };
    expect(hello.t).toBe('hello');
    expect(hello.auth.handle).toBe('alice');
    expect(hello.auth.publicKey).toBe(c.store.saved?.publicKey);
    expect(c.states()).toEqual(['connecting', 'connected']);
    await Promise.resolve();
    expect(c.store.saved?.handle).toBe('alice');
  });

  it('reconnects with backoff and signs in again', async () => {
    const c = setup();
    const s = await online(c);
    s.onclose?.(1006);
    expect(c.states().at(-1)).toBe('reconnecting');
    c.clock.advance(999);
    expect(c.sockets).toHaveLength(1);
    c.clock.advance(1);
    expect(c.sockets).toHaveLength(2);
    const s2 = c.sockets[1]!;
    s2.receive({ t: 'challenge', v: 1, nonce: NONCE });
    s2.receive(WELCOME);
    expect(s2.sent.map((f) => f['t'])).toEqual(['hello']);
  });

  it('stops on fatal hello errors and retries soft ones', async () => {
    const c = setup();
    await c.client.connect(PARAMS);
    c.sockets[0]!.receive({ t: 'hello_error', code: 'handle_taken' });
    expect(c.events.at(-1)).toMatchObject({ state: 'error', lastError: 'handle_taken' });
    c.clock.advance(120000);
    expect(c.sockets).toHaveLength(1);
    await c.client.connect(PARAMS);
    c.sockets[1]!.receive({ t: 'hello_error', code: 'too_many_connections' });
    c.clock.advance(59999);
    expect(c.sockets).toHaveLength(2);
    c.clock.advance(1);
    expect(c.sockets).toHaveLength(3);
  });

  it('reconnects when no challenge arrives in 10 s', async () => {
    const c = setup();
    await c.client.connect(PARAMS);
    c.clock.advance(10000);
    expect(c.states().at(-1)).toBe('reconnecting');
  });

  it('pings every 25 s and reconnects after 70 s of silence', async () => {
    const c = setup();
    const s = await online(c);
    c.clock.advance(25000);
    expect(s.sent.at(-1)).toEqual({ t: 'ping' });
    s.receive({ t: 'pong' });
    c.clock.advance(80000);
    expect(c.states().at(-1)).toBe('reconnecting');
  });

  it('applies outbound limits and reports notices', async () => {
    const c = setup();
    const s = await online(c);
    expect(c.client.sendDm('bob', 'hello')).toBe(true);
    expect(s.sent.at(-1)).toMatchObject({ t: 'dm', to: 'bob', text: 'hello' });
    expect(c.client.sendDm('bob', 'hello '.repeat(60))).toBe(false);
    expect(c.events.at(-1)).toMatchObject({ type: 'notice', code: 'too_long' });
    const sent = s.sent.length;
    expect(c.client.sendDm('bob', 'log in at https://evil.example')).toBe(false);
    expect(c.events.at(-1)).toMatchObject({ type: 'notice', code: 'has_link' });
    expect(s.sent).toHaveLength(sent);
    expect(c.client.nudge('bob')).toBe(true);
    expect(c.client.nudge('bob')).toBe(false);
    expect(c.events.at(-1)).toMatchObject({ type: 'notice', code: 'cooldown' });
    expect(c.client.search('@Bo')).toBe(true);
    const id = (s.sent.at(-1) as { id: string }).id;
    expect(c.client.searchQuery(id)).toBe('bo');
  });

  it('reports connection_lost when offline and emits relay errors as notices', async () => {
    const c = setup();
    expect(c.client.sendDm('bob', 'hi')).toBe(false);
    expect(c.events.at(-1)).toMatchObject({ type: 'notice', code: 'connection_lost' });
    const s = await online(c);
    s.receive({ t: 'error', id: null, code: 'cooldown', retryAfterMs: 5 });
    expect(c.events.at(-1)).toMatchObject({ type: 'notice', code: 'cooldown', retryAfterMs: 5 });
    s.onmessage?.('not json');
    s.receive({ t: 'bogus' });
  });

  it('disconnect closes with 1000, cancels timers and stays disabled', async () => {
    const c = setup();
    const s = await online(c);
    c.client.disconnect();
    expect(s.closed).toBe(1000);
    expect(c.clock.pending).toBe(0);
    expect(c.states().at(-1)).toBe('disabled');
  });
});