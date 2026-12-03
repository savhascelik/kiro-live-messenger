import { describe, expect, it } from 'vitest';
import type { ConnectionState, ServerFrame } from '@kiro-live-messenger/protocol';
import { createWebRelayClient } from '../src/lobby/relayClient';
import { createWebIdentity } from '../src/lobby/webIdentity';
import { FakeSocket, MemoryStorage, NONCE, flush, subtle } from './fakes';

const PRESENCE = { status: 'online' as const, pm: '', searchable: false, allowNudges: true };
const WELCOME = { t: 'welcome', handle: 'webby', serverTime: 1, contacts: [], requestsIn: [], blocked: [] };

function setup() {
  const sockets: FakeSocket[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const identity = createWebIdentity(subtle, new MemoryStorage());
  const client = createWebRelayClient({
    createSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    identity,
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
    clearTimeout: () => undefined,
    now: () => 0,
    location: { protocol: 'https:', host: 'livemessenger.flownie.com' },
  });
  const frames: ServerFrame[] = [];
  const states: ConnectionState[] = [];
  client.onFrame((f) => frames.push(f));
  client.onState((s) => states.push(s));
  return { sockets, timers, identity, client, frames, states };
}

async function online(c: ReturnType<typeof setup>) {
  c.client.connect('webby', PRESENCE);
  const s = c.sockets.at(-1)!;
  s.receive({ t: 'challenge', v: 1, nonce: NONCE });
  await flush();
  s.receive(WELCOME);
  return s;
}

describe('web relay client', () => {
  it('signs in to its own origin with a key, never as a guest', async () => {
    const c = setup();
    const s = await online(c);
    expect(s.url).toBe('wss://livemessenger.flownie.com/ws');
    expect(s.sent[0]).toMatchObject({ t: 'hello', client: 'web', auth: { kind: 'key', handle: 'webby' } });
    expect(c.states).toEqual(['connecting', 'connected']);
    expect(c.identity.handle()).toBe('webby');
  });

  it('sends 1:1 messages, nudges, searches and contact frames', async () => {
    const c = setup();
    const s = await online(c);
    expect(c.client.dm('bob', 'hello').ok).toBe(true);
    expect(c.client.nudge('bob').ok).toBe(true);
    expect(c.client.search('bo').ok).toBe(true);
    expect(c.client.contactAdd('bob').ok).toBe(true);
    expect(c.client.send({ t: 'contact_respond', handle: 'amy', accept: true }).ok).toBe(true);
    expect(s.sent.slice(1).map((f) => f['t'])).toEqual(['dm', 'nudge', 'search', 'contact_add', 'contact_respond']);
  });

  it('refuses links, code and repeat nudges before anything is sent', async () => {
    const c = setup();
    const s = await online(c);
    expect(c.client.dm('bob', 'see https://evil.example')).toMatchObject({ ok: false, code: 'has_link' });
    expect(c.client.dm('bob', '```js\nconst a = 1;\n```')).toMatchObject({ ok: false, code: 'looks_like_code' });
    c.client.nudge('bob');
    expect(c.client.nudge('bob')).toMatchObject({ ok: false, code: 'cooldown' });
    expect(s.sent.filter((f) => f['t'] === 'dm')).toHaveLength(0);
  });

  it('reports connection_lost before sign-in and reconnects with backoff', async () => {
    const c = setup();
    expect(c.client.dm('bob', 'hi')).toMatchObject({ ok: false, code: 'connection_lost' });
    const s = await online(c);
    s.onclose?.();
    expect(c.states.at(-1)).toBe('reconnecting');
    c.timers.find((t) => t.ms === 2000)?.fn();
    expect(c.sockets).toHaveLength(2);
  });

  it('stops retrying after a fatal hello error and closes cleanly', async () => {
    const c = setup();
    c.client.connect('webby', PRESENCE);
    c.sockets[0]!.receive({ t: 'hello_error', code: 'handle_taken' });
    expect(c.frames.at(-1)).toEqual({ t: 'hello_error', code: 'handle_taken' });
    c.sockets[0]!.onclose?.();
    expect(c.states.at(-1)).toBe('disabled');
    c.client.close();
    expect(c.states.at(-1)).toBe('disabled');
  });
});
