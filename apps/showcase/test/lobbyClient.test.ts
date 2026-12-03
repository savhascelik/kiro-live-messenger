import { describe, expect, it } from 'vitest';
import type { ConnectionState, ServerFrame } from '@kiro-live-messenger/protocol';
import { createLobbyClient } from '../src/lobby/lobbyClient';
import type { SocketLike } from '../src/lobby/lobbyClient';

class FakeSocket implements SocketLike {
  sent: Record<string, unknown>[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(): void {
    this.closed = true;
  }
  receive(frame: unknown): void {
    this.onmessage?.({ data: typeof frame === 'string' ? frame : JSON.stringify(frame) });
  }
}

const NONCE = 'A'.repeat(43);
const welcome = { t: 'welcome', handle: 'guest_ab12', guest: true, serverTime: 1, contacts: [], requestsIn: [], blocked: [] };

function setup(protocol = 'https:') {
  let now = 1000;
  const sockets: FakeSocket[] = [];
  const timers: { fn: () => void; ms: number; dead: boolean }[] = [];
  const client = createLobbyClient({
    createSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    setTimeout: (fn, ms) => {
      const t = { fn, ms, dead: false };
      timers.push(t);
      return t;
    },
    clearTimeout: (h) => void ((h as { dead: boolean }).dead = true),
    now: () => now,
    location: { protocol, host: 'live.example.test' },
  });
  const states: ConnectionState[] = [];
  const frames: ServerFrame[] = [];
  client.onState((s) => states.push(s));
  client.onFrame((f) => frames.push(f));
  const connectAndWelcome = (): FakeSocket => {
    client.connect();
    const sock = sockets[sockets.length - 1] as FakeSocket;
    sock.receive({ t: 'challenge', v: 1, nonce: NONCE });
    sock.receive(welcome);
    return sock;
  };
  return { client, sockets, timers, states, frames, connectAndWelcome, advance: (ms: number) => void (now += ms) };
}

describe('lobby client', () => {
  it('connects to the own host and sends a guest hello after the challenge', () => {
    const { client, sockets, states, frames } = setup();
    client.connect();
    const sock = sockets[0] as FakeSocket;
    expect(sock.url).toBe('wss://live.example.test/ws');
    sock.receive({ t: 'challenge', v: 1, nonce: NONCE });
    expect(sock.sent[0]).toMatchObject({ t: 'hello', v: 1, client: 'web', auth: { kind: 'guest' }, status: 'online' });
    sock.receive(welcome);
    expect(states).toEqual(['connecting', 'connected']);
    expect(frames.map((f) => f.t)).toEqual(['welcome']);
  });

  it('uses ws on plain http pages and ignores malformed frames', () => {
    const { client, sockets, frames } = setup('http:');
    client.connect();
    expect(sockets[0]?.url).toBe('ws://live.example.test/ws');
    sockets[0]?.receive('not json');
    sockets[0]?.receive({ t: 'welcome', handle: 5 });
    expect(frames).toEqual([]);
  });

  it('sanitizes before sending and rate limits chat', () => {
    const { client, connectAndWelcome } = setup();
    expect(client.say('hello')).toEqual({ ok: false, code: 'offline', retryAfterMs: null });
    const sock = connectAndWelcome();
    expect(client.say('   ')).toMatchObject({ ok: false, code: 'empty' });
    expect(client.say('```code```')).toMatchObject({ ok: false, code: 'looks_like_code' });
    expect(client.say('word '.repeat(80))).toMatchObject({ ok: false, code: 'too_long' });
    expect(sock.sent).toHaveLength(1);
    for (let i = 0; i < 5; i++) expect(client.say(`hello ${i}`)).toEqual({ ok: true });
    const blocked = client.say('one more');
    expect(blocked).toMatchObject({ ok: false, code: 'rate_limited' });
    expect(sock.sent.filter((f) => f['t'] === 'lobby_say')).toHaveLength(5);
  });

  it('enforces the 30 s nudge cooldown per target', () => {
    const { client, connectAndWelcome, advance } = setup();
    const sock = connectAndWelcome();
    expect(client.nudge('bob')).toEqual({ ok: true });
    expect(client.nudge('bob')).toMatchObject({ ok: false, code: 'cooldown', retryAfterMs: 30000 });
    expect(client.nudge('amy')).toEqual({ ok: true });
    advance(30000);
    expect(client.nudge('bob')).toEqual({ ok: true });
    expect(sock.sent.filter((f) => f['t'] === 'nudge')).toHaveLength(3);
  });

  it('reconnects with backoff from 2 s to 30 s and resets after a welcome', () => {
    const { client, sockets, timers, states, connectAndWelcome } = setup();
    connectAndWelcome();
    const delays: number[] = [];
    for (let i = 0; i < 6; i++) {
      sockets[sockets.length - 1]?.onclose?.();
      const t = timers.filter((x) => !x.dead && x.ms >= 2000 && x.ms !== 25000).pop();
      delays.push(t?.ms ?? -1);
      t!.dead = true;
      t!.fn();
    }
    expect(delays).toEqual([2000, 4000, 8000, 16000, 30000, 30000]);
    expect(states).toContain('reconnecting');
    sockets[sockets.length - 1]?.receive({ t: 'challenge', v: 1, nonce: NONCE });
    sockets[sockets.length - 1]?.receive(welcome);
    sockets[sockets.length - 1]?.onclose?.();
    expect(timers.filter((x) => !x.dead && x.ms === 2000)).toHaveLength(1);
    client.close();
    expect(states[states.length - 1]).toBe('disabled');
  });

  it('sends status, prefs and join frames only after the welcome', () => {
    const { client, connectAndWelcome } = setup();
    client.setStatus('busy');
    const sock = connectAndWelcome();
    expect(sock.sent[0]).toMatchObject({ status: 'busy' });
    client.setAllowNudges(true);
    client.join();
    client.block('bob');
    expect(sock.sent.slice(1).map((f) => f['t'])).toEqual(['prefs', 'lobby_join', 'block']);
  });
});
