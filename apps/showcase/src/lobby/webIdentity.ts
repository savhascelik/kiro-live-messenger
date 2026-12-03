import { authMessage } from '@kiro-live-messenger/protocol';

/**
 * Browser identity: an Ed25519 key made with the built-in WebCrypto API and kept in
 * localStorage on this device. No password, no email. The relay verifies the same signature
 * over the same challenge as for the extension, so a browser user owns a real @handle.
 */
export interface WebIdentity {
  /** The claimed handle once the relay accepted it, else null. */
  handle(): string | null;
  setHandle(handle: string | null): void;
  /** Public key (base64url, 32 raw bytes) and signature (base64url, 64 bytes) for a hello. */
  sign(nonce: string, handle: string): Promise<{ publicKey: string; signature: string }>;
  clear(): void;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface Saved {
  v: 1;
  handle: string | null;
  publicKey: string;
  privateKey: string; // pkcs8, base64url
}

const KEY = 'klm.web.identity';
const ALG = { name: 'Ed25519' } as const;

export function toB64u(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(text: string): Uint8Array<ArrayBuffer> {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function load(storage: StorageLike): Saved | null {
  try {
    const v = JSON.parse(storage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    if (!v || v.v !== 1 || typeof v.publicKey !== 'string' || typeof v.privateKey !== 'string') return null;
    return { v: 1, handle: typeof v.handle === 'string' ? v.handle : null, publicKey: v.publicKey, privateKey: v.privateKey };
  } catch {
    return null;
  }
}

export function createWebIdentity(subtle: SubtleCrypto, storage: StorageLike): WebIdentity {
  let saved = load(storage);
  const persist = (): void => {
    try {
      if (saved) storage.setItem(KEY, JSON.stringify(saved));
    } catch {
      /* private mode: the identity lives for this tab only */
    }
  };
  const ensure = async (): Promise<Saved> => {
    if (saved) return saved;
    const pair = (await subtle.generateKey(ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
    const publicKey = toB64u(await subtle.exportKey('raw', pair.publicKey));
    const privateKey = toB64u(await subtle.exportKey('pkcs8', pair.privateKey));
    saved = { v: 1, handle: null, publicKey, privateKey };
    persist();
    return saved;
  };
  return {
    handle: () => saved?.handle ?? null,
    setHandle(handle) {
      if (!saved) return;
      saved = { ...saved, handle };
      persist();
    },
    async sign(nonce, handle) {
      const id = await ensure();
      const key = await subtle.importKey('pkcs8', fromB64u(id.privateKey), ALG, false, ['sign']);
      const data = new TextEncoder().encode(authMessage(nonce, handle));
      return { publicKey: id.publicKey, signature: toB64u(await subtle.sign(ALG, key, data)) };
    },
    clear() {
      saved = null;
      try {
        storage.removeItem(KEY);
      } catch {
        /* nothing stored */
      }
    },
  };
}
