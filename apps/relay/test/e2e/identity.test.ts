import { afterEach, describe, expect, it } from 'vitest';
import { MemoryIdentity, Raw, signIn, startTestRelay } from './helpers';
import type { TestRelay } from './helpers';
import { generateIdentity, signChallenge } from '@kiro-live-messenger/net-client';

let relay: TestRelay | undefined;
afterEach(async () => {
  await relay?.cleanup();
  relay = undefined;
});

describe('identity over the wire', () => {
  it('claims a handle, reconnects with the same key and rejects other keys', async () => {
    relay = await startTestRelay();
    const store = new MemoryIdentity();
    const a = await signIn(relay.url, 'alice', {}, store);
    expect(a.events.find((e) => e.type === 'frame' && e.frame.t === 'welcome')).toBeTruthy();
    a.client.disconnect();
    const again = await signIn(relay.url, 'alice', {}, store);
    expect(again.events.some((e) => e.type === 'state' && e.state === 'connected')).toBe(true);
    const thief = await signIn(relay.url, 'alice');
    expect(thief.events.at(-1)).toMatchObject({ type: 'state', state: 'error', lastError: 'handle_taken' });
    const other = await signIn(relay.url, 'alice2', {}, store);
    expect(other.events.at(-1)).toMatchObject({ state: 'error', lastError: 'key_has_other_handle' });
    for (const c of [again, thief, other]) c.client.disconnect();
  });

  it('refuses reserved and invalid handles', async () => {
    relay = await startTestRelay();
    const c = await signIn(relay.url, 'admin');
    expect(c.events.at(-1)).toMatchObject({ state: 'error', lastError: 'handle_reserved' });
    const g = await signIn(relay.url, 'guest_abcd');
    expect(g.events.at(-1)).toMatchObject({ state: 'error', lastError: 'handle_reserved' });
  });

  it('fails with bad_signature for a forged signature', async () => {
    relay = await startTestRelay();
    const raw = await Raw.open(relay.url);
    const challenge = await raw.waitFor('challenge');
    const id = generateIdentity();
    const forged = signChallenge(id, 'someothernonce', 'mallory');
    raw.send({
      t: 'hello', v: 1, client: 'extension', status: 'online', pm: '', prefs: { searchable: false, allowNudges: false },
      auth: { kind: 'key', handle: 'mallory', publicKey: id.publicKey, signature: forged },
    });
    expect(challenge['nonce']).toBeTruthy();
    expect((await raw.waitFor('hello_error'))['code']).toBe('bad_signature');
    expect(await raw.closed()).toBe(4000);
  });

  it('keeps a registered handle bound to its key after a restart', async () => {
    relay = await startTestRelay();
    const store = new MemoryIdentity();
    (await signIn(relay.url, 'persist', {}, store)).client.disconnect();
    const dataDir = relay.dataDir;
    await relay.close();
    relay = await startTestRelay({ dataDir });
    const thief = await signIn(relay.url, 'persist');
    expect(thief.events.at(-1)).toMatchObject({ state: 'error', lastError: 'handle_taken' });
    const owner = await signIn(relay.url, 'persist', {}, store);
    expect(owner.events.some((e) => e.type === 'state' && e.state === 'connected')).toBe(true);
    owner.client.disconnect();
  });
});