import { createPublicKey, verify } from 'node:crypto';
import { HANDLE_PATTERN, authMessage, isReservedHandle } from '@kiro-live-messenger/protocol';
import type { ClientFrame, HelloErrorCode } from '@kiro-live-messenger/protocol';

type KeyHello = Extract<ClientFrame, { t: 'hello' }>;

/** Checks handle syntax and the Ed25519 signature over the challenge. Returns an error code or null. */
export function verifyKeyHello(frame: KeyHello, nonce: string): HelloErrorCode | null {
  const auth = frame.auth;
  if (auth.kind !== 'key') return null;
  if (!HANDLE_PATTERN.test(auth.handle)) return 'handle_invalid';
  if (isReservedHandle(auth.handle)) return 'handle_reserved';
  try {
    const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: auth.publicKey }, format: 'jwk' });
    const ok = verify(null, Buffer.from(authMessage(nonce, auth.handle)), key, Buffer.from(auth.signature, 'base64url'));
    return ok ? null : 'bad_signature';
  } catch {
    return 'bad_signature';
  }
}