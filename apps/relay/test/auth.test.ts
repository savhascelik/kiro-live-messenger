import { generateIdentity, signChallenge } from '@kiro-live-messenger/net-client';
import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { authMessage } from '@kiro-live-messenger/protocol';
import { verifyKeyHello } from '../src/auth';

type Hello = Parameters<typeof verifyKeyHello>[0];
const nonce = 'N'.repeat(43);
function hello(handle: string, publicKey: string, signature: string): Hello {
  return { t: 'hello', v: 1, client: 'extension', status: 'online', pm: '', prefs: { searchable: false, allowNudges: false }, auth: { kind: 'key', handle, publicKey, signature } };
}

describe('verifyKeyHello', () => {
  const id = generateIdentity();
  it('accepts a valid signature', () => {
    expect(verifyKeyHello(hello('alice', id.publicKey, signChallenge(id, nonce, 'alice')), nonce)).toBeNull();
  });
  it('rejects wrong nonce, wrong handle and wrong key', () => {
    const sig = signChallenge(id, nonce, 'alice');
    expect(verifyKeyHello(hello('alice', id.publicKey, sig), 'M'.repeat(43))).toBe('bad_signature');
    expect(verifyKeyHello(hello('bobby', id.publicKey, sig), nonce)).toBe('bad_signature');
    expect(verifyKeyHello(hello('alice', generateIdentity().publicKey, sig), nonce)).toBe('bad_signature');
    expect(verifyKeyHello(hello('alice', 'A'.repeat(43), 'B'.repeat(86)), nonce)).toBe('bad_signature');
  });
  it('accepts a browser WebCrypto Ed25519 signature (the showcase identity)', async () => {
    const { subtle } = webcrypto;
    const pair = (await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as unknown as webcrypto.CryptoKeyPair;
    const publicKey = Buffer.from(await subtle.exportKey('raw', pair.publicKey)).toString('base64url');
    const data = new TextEncoder().encode(authMessage(nonce, 'webby'));
    const signature = Buffer.from(await subtle.sign({ name: 'Ed25519' }, pair.privateKey, data)).toString('base64url');
    expect(verifyKeyHello({ ...hello('webby', publicKey, signature), client: 'web' }, nonce)).toBeNull();
  });
  it('rejects reserved and look-alike system handles', () => {
    const sig = signChallenge(id, nonce, 'admin');
    expect(verifyKeyHello(hello('admin', id.publicKey, sig), nonce)).toBe('handle_reserved');
    expect(verifyKeyHello(hello('guest_abcd', id.publicKey, sig), nonce)).toBe('handle_reserved');
    expect(verifyKeyHello(hello('Bad!', id.publicKey, sig), nonce)).toBe('handle_invalid');
  });
});