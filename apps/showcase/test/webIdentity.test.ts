import { describe, expect, it } from 'vitest';
import { authMessage } from '@kiro-live-messenger/protocol';
import { createWebIdentity, fromB64u, toB64u } from '../src/lobby/webIdentity';
import { MemoryStorage, subtle } from './fakes';

describe('web identity', () => {
  it('signs the challenge with an Ed25519 key the relay can verify', async () => {
    const id = createWebIdentity(subtle, new MemoryStorage());
    const { publicKey, signature } = await id.sign('abc', 'webby');
    expect(publicKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(signature).toMatch(/^[A-Za-z0-9_-]{86}$/);
    // The relay imports the key as a JWK with x = publicKey; do the same here.
    const key = await subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: publicKey }, { name: 'Ed25519' }, false, ['verify']);
    const data = new TextEncoder().encode(authMessage('abc', 'webby'));
    expect(await subtle.verify({ name: 'Ed25519' }, key, fromB64u(signature), data)).toBe(true);
    expect(await subtle.verify({ name: 'Ed25519' }, key, fromB64u(signature), new TextEncoder().encode(authMessage('abc', 'other')))).toBe(false);
  });

  it('keeps the same key and handle across page loads, and forgets them on clear', async () => {
    const storage = new MemoryStorage();
    const first = createWebIdentity(subtle, storage);
    const a = await first.sign('n1', 'webby');
    first.setHandle('webby');
    const second = createWebIdentity(subtle, storage);
    expect(second.handle()).toBe('webby');
    expect((await second.sign('n2', 'webby')).publicKey).toBe(a.publicKey);
    second.clear();
    expect(createWebIdentity(subtle, storage).handle()).toBeNull();
  });

  it('ignores a corrupt stored identity', () => {
    const storage = new MemoryStorage();
    storage.setItem('klm.web.identity', '{"v":1,"publicKey":5}');
    expect(createWebIdentity(subtle, storage).handle()).toBeNull();
  });

  it('round-trips base64url', () => {
    const bytes = new Uint8Array([0, 251, 255, 62, 63]);
    expect([...fromB64u(toB64u(bytes))]).toEqual([...bytes]);
  });
});
