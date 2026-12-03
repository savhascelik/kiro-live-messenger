import { createPublicKey, verify } from 'node:crypto';
import { authMessage } from '@kiro-live-messenger/protocol';
import { describe, expect, it } from 'vitest';
import { generateIdentity, isStoredIdentity, signChallenge } from '../src/identity';

describe('identity', () => {
  it('generates a 43-char public key and a verifiable signature', () => {
    const id = generateIdentity();
    expect(id.publicKey).toHaveLength(43);
    expect(isStoredIdentity(id)).toBe(true);
    const sig = signChallenge(id, 'nonce', 'alice');
    expect(sig).toHaveLength(86);
    const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: id.publicKey }, format: 'jwk' });
    expect(verify(null, Buffer.from(authMessage('nonce', 'alice')), key, Buffer.from(sig, 'base64url'))).toBe(true);
    expect(verify(null, Buffer.from(authMessage('nonce', 'bob')), key, Buffer.from(sig, 'base64url'))).toBe(false);
  });
  it('rejects malformed stored identities', () => {
    expect(isStoredIdentity(null)).toBe(false);
    expect(isStoredIdentity({ publicKey: 'x', privateKeyPkcs8: 'y', handle: null })).toBe(false);
  });
});