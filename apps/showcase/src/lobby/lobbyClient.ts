import { createWebRelayClient } from './relayClient';
import type { SocketLike, WebRelayClient } from './relayClient';
import { createWebIdentity } from './webIdentity';
import type { WebIdentity } from './webIdentity';

export interface BrowserRelay {
  client: WebRelayClient;
  identity: WebIdentity;
}

/**
 * Browser wiring: the only place in the showcase that opens a socket. It connects to the
 * page's own origin and signs in with a WebCrypto Ed25519 key kept in localStorage.
 */
export function createBrowserRelay(): BrowserRelay {
  const identity = createWebIdentity(window.crypto.subtle, window.localStorage);
  const client = createWebRelayClient({
    createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    identity,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
    location: window.location,
  });
  return { client, identity };
}
