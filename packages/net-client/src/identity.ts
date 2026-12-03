import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { authMessage } from '@kiro-live-messenger/protocol';

export interface StoredIdentity {
  publicKey: string; // base64url of the raw 32-byte Ed25519 key (JWK "x")
  privateKeyPkcs8: string; // base64url of the PKCS#8 DER private key
  handle: string | null;
}

export interface IdentityStore {
  load(): Promise<StoredIdentity | null>;
  save(identity: StoredIdentity): Promise<void>;
}

export function generateIdentity(): StoredIdentity {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const x = publicKey.export({ format: 'jwk' }).x;
  if (typeof x !== 'string') throw new Error('ed25519 export failed');
  return {
    publicKey: x,
    privateKeyPkcs8: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64url'),
    handle: null,
  };
}

export function signChallenge(identity: StoredIdentity, nonce: string, handle: string): string {
  const key = createPrivateKey({ key: Buffer.from(identity.privateKeyPkcs8, 'base64url'), format: 'der', type: 'pkcs8' });
  return sign(null, Buffer.from(authMessage(nonce, handle)), key).toString('base64url');
}

export function isStoredIdentity(x: unknown): x is StoredIdentity {
  if (typeof x !== 'object' || x === null) return false;
  const v = x as Record<string, unknown>;
  return (
    typeof v['publicKey'] === 'string' &&
    v['publicKey'].length === 43 &&
    typeof v['privateKeyPkcs8'] === 'string' &&
    v['privateKeyPkcs8'].length > 0 &&
    (v['handle'] === null || typeof v['handle'] === 'string')
  );
}