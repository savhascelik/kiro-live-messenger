import { describe, expect, it } from 'vitest';
import { RelayClient } from '../src/client';
import type { ConnectParams, RelayClientEvent } from '../src/client';
import type { StoredIdentity } from '../src/identity';
import { FakeClock, FakeSocket, MemoryIdentityStore } from './fakes';

const PARAMS: ConnectParams = { handle: 'alice', status: 'online', pm: '', prefs: { searchable: false, allowNudges: false } };
const OTHER: ConnectParams = { ...PARAMS, handle: 'bob' };

/** Identity store whose load() and save() resolve only when the test says so. */
class DeferredStore extends MemoryIdentityStore {
  loads: Array<{ resolve: (v: StoredIdentity | null) => void; reject: (e: Error) => void }> = [];
  saves: Array<() => void> = [];
  override load(): Promise<StoredIdentity | null> {
    return new Promise((resolve, reject) => this.loads.push({ resolve, reject }));
  }
  override save(identity: StoredIdentity): Promise<void> {
    this.saved = identity;
    return new Promise((resolve) => this.saves.push(resolve));
  }
}

function setup() {
  const clock = new FakeClock();
  const sockets: FakeSocket[] = [];
  const store = new DeferredStore();
  const events: RelayClientEvent[] = [];
  const client = new RelayClient({
    url: 'wss://livemessenger.flownie.com/ws', version: '1.0.0', identityStore: store, now: clock.now, random: () => 1,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    createSocket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
  });
  client.on((e) => events.push(e));
  const states = () => events.flatMap((e) => (e.type === 'state' ? [e.state] : []));
  return { sockets, store, client, states };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('RelayClient connect races', () => {
  it('opens no socket when disconnect() lands during load()', async () => {
    const c = setup();
    const pending = c.client.connect(PARAMS);
    c.client.disconnect();
    c.store.loads[0]!.resolve(null);
    await flush();
    c.store.saves[0]?.();
    await pending;
    expect(c.sockets).toHaveLength(0);
    expect(c.states()).not.toContain('connecting');
    expect(c.states().at(-1)).toBe('disabled');
  });

  it('opens no socket when disconnect() lands during save()', async () => {
    const c = setup();
    const pending = c.client.connect(PARAMS);
    c.store.loads[0]!.resolve(null);
    await flush();
    c.client.disconnect();
    c.store.saves[0]!();
    await pending;
    expect(c.sockets).toHaveLength(0);
    expect(c.states().at(-1)).toBe('disabled');
  });

  it('keeps disabled state when load() fails after disconnect()', async () => {
    const c = setup();
    const pending = c.client.connect(PARAMS);
    c.client.disconnect();
    c.store.loads[0]!.reject(new Error('disk'));
    await pending;
    expect(c.sockets).toHaveLength(0);
    expect(c.states()).not.toContain('error');
  });

  it('opens exactly one socket for overlapping connect() calls', async () => {
    const c = setup();
    const first = c.client.connect(PARAMS);
    const second = c.client.connect(OTHER);
    c.store.loads[1]!.resolve(null);
    await flush();
    c.store.saves[0]!();
    await second;
    c.store.loads[0]!.resolve(null);
    await first;
    expect(c.store.saves).toHaveLength(1);
    expect(c.sockets).toHaveLength(1);
    expect(c.states().filter((s) => s === 'connecting')).toHaveLength(1);
  });
});
