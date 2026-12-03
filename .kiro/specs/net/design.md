# Net (relay + Extension Host client): design

## Overview

The relay is one Node process: `node:http` serves the static showcase and `/healthz`, a `ws` `WebSocketServer` in `noServer` mode handles `/ws` upgrades, an in-memory hub routes frames, and a small JSON file store keeps registered handles. Every inbound frame goes through `parseClientFrame` (protocol) and every text through `sanitizeChatText`; outbound frames are built from server state, never by echoing client objects. The net client is a reconnecting state machine around an injected socket factory, so it is tested against the real relay in integration tests and against a fake socket in unit tests. Stack: TypeScript, Node 24 built-ins, `ws` 8.18.3, `@kiro-live-messenger/protocol`, esbuild, Vitest.

## Relay files (`apps/relay/src/`)

| File | Responsibility |
| --- | --- |
| `main.ts` | `loadConfig(process.env)`, create store, `startRelay(config)`, SIGINT/SIGTERM graceful stop |
| `config.ts` | env parsing and validation |
| `relay.ts` | `startRelay(config, deps?) → Promise<{ port, close() }>` used by `main.ts` and tests |
| `log.ts` | JSON line logger, `ipHash(ip)` (first 8 hex chars of SHA-256 with a per-process random salt) |
| `http/server.ts` | request router: `/healthz`, static, 405 |
| `http/static.ts` | `resolveStaticPath(root, urlPath)`, mime map, cache headers |
| `http/headers.ts` | security headers and showcase CSP |
| `ws/upgrade.ts` | path, origin, per-IP checks, `handleUpgrade` |
| `ws/connection.ts` | `Connection`: challenge, hello timeout, frame bucket, bad-frame counter, heartbeat, `send` |
| `auth.ts` | `verifyKeyHello(frame, nonce)` |
| `hub/hub.ts` | identity registry, dispatch by frame type |
| `hub/presence.ts` | presence view and fan-out |
| `hub/lobby.ts` | join, leave, say, backlog |
| `hub/direct.ts` | DMs |
| `hub/nudge.ts` | Nudge rules |
| `hub/contacts.ts` | add, respond, remove, block, unblock, search |
| `store/types.ts` | `UserRecord`, `Store` |
| `store/memoryStore.ts` | in-memory `Store` |
| `store/fileStore.ts` | memory store plus debounced JSON persistence |

## Configuration (`config.ts`)

| Env | Type / rule | Default | Invalid value |
| --- | --- | --- | --- |
| `PORT` | int 0..65535 | `8080` | fatal |
| `HOST` | non-empty string | `0.0.0.0` | fatal |
| `SHOWCASE_DIR` | path, resolved | `./public` | a missing dir is allowed (static 404, warn once) |
| `RELAY_DATA_DIR` | path, resolved, created if missing | `./.data` | fatal if it cannot be created |
| `ALLOWED_ORIGINS` | comma list of `http(s)://host[:port]` | `https://livemessenger.flownie.com,http://localhost:8080,http://127.0.0.1:8080` | fatal |
| `TRUST_PROXY` | `0` or `1` | `0` | fatal |
| `LOG_LEVEL` | `info`, `warn`, `error` | `info` | fatal |

Paths are resolved with `path.resolve(value)`; never call `process.cwd()` explicitly (the `net-privacy` audit bans that identifier in net code). Fatal config errors print one line `config error: <VAR> <reason>` to stderr and exit 1 (the only place the relay exits on its own). With `TRUST_PROXY=1` the client IP is the first entry of `X-Forwarded-For`, otherwise `socket.remoteAddress`.

## HTTP

`/healthz` returns `{"ok":true,"connections":<n>}` with `Cache-Control: no-store`. Static: decode with `decodeURIComponent` in try/catch (400 on failure), reject `\0`, any segment starting with `.`, and any resolved path not inside `root + path.sep`; directories map to `index.html`; unknown files 404. Mime map: html, js, mjs, css, svg, png, ico, json, txt, webmanifest. `Cache-Control: no-cache` for html, `public, max-age=3600` otherwise. Headers on every response: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin`, and the CSP:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' <ws origins>; media-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

`<ws origins>` is `ALLOWED_ORIGINS` with `https://` mapped to `wss://` and `http://` to `ws://`.

## WebSocket upgrade and connection

`new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate: false, clientTracking: false })`. In `upgrade`: refuse with a raw `HTTP/1.1 <code>` response and `socket.destroy()` when the path is not `/ws` (404), the `Origin` header is present and not allowed (403), the IP has `MAX_CONNECTIONS_PER_IP` open (429), or the per-IP `CONNECT_RATE` bucket is empty (429). Per-IP state is keyed by `ipHash`.

`Connection` states `challenged` → `ready` → `closed`. On open: send `challenge` (`crypto.randomBytes(32)` base64url), start a 10 s hello timer. Every text frame: `FRAME_RATE` bucket (empty closes 1008 `rate`), then `parseClientFrame` (null → `error bad_request`, after `MAX_BAD_FRAMES` close 1008). Binary frames close 1008. A non-hello frame in `challenged` or a second hello closes 1008. Heartbeat: `ws.ping()` every `HEARTBEAT_MS`; if no pong or frame for `IDLE_TIMEOUT_MS`, `terminate()`. `send(frame)` does `JSON.stringify` and drops the frame if `bufferedAmount > 1 MB` (slow consumer protection; log warn once per connection).

## Identity (`auth.ts`, `hub/hub.ts`)

Key hello: `normalizeHandle(frame.auth.handle)` must equal the given handle (`handle_invalid`), `isReservedHandle` (`handle_reserved`), signature check with `crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: publicKey }, format: 'jwk' })` and `crypto.verify(null, Buffer.from(authMessage(nonce, handle)), key, Buffer.from(signature, 'base64url'))` in try/catch (`bad_signature`). Then the store: key bound to a different handle → `key_has_other_handle`; handle bound to a different key → `handle_taken`; unknown → create `UserRecord` with the hello prefs. Hello prefs update `searchable`/`allowNudges` on every login (the extension settings are the source of truth). More than `MAX_CONNECTIONS_PER_IDENTITY` → `too_many_connections`. `hello_error` is followed by close code 4000.

Guest hello: handle `guest_` + 4 chars of `[a-z0-9]` from `crypto.randomInt`, retried until unused among online identities; `searchable` forced false; `allowNudges` from prefs.

Online identity state (memory): `connections`, `status`, `pm` (re-sanitized with `sanitizePersonalMessage`; on failure stored as `''`), `guest`, `inLobby` (true if any of its connections joined), `chatBucket`, `searchBucket`, `contactBucket`, session-only `blocked` for guests. A global `CooldownMap(NUDGE_COOLDOWN_MS)` keyed `from>to`.

## Store

```ts
interface UserRecord { handle: string; publicKey: string; createdAt: number; searchable: boolean; allowNudges: boolean;
  contacts: string[]; requestsIn: string[]; blocked: string[] }
interface Store { byHandle(h): UserRecord | undefined; byKey(k): UserRecord | undefined; create(r): void;
  update(h, fn: (r: UserRecord) => void): void; searchable(prefix, limit): UserRecord[]; flush(): Promise<void> }
```

`fileStore` loads `users.json` (`{ v: 1, users: UserRecord[] }`) at start; a parse or shape error renames the file to `users.json.corrupt-<ms>`, logs `store_corrupt` at error and starts empty (recoverable, data preserved on disk). Writes are debounced 1 s and atomic (`users.json.tmp` then `rename`); a write failure logs `store_write_failed` at warn and retries on the next change. `close()` flushes.

## Hub rules

Recipients are always computed from server state. "Blocked either way" means `a.blocked` has `b` or `b.blocked` has `a`.

- `status`/`prefs`: update state, broadcast `presence` to online mutual contacts and, when `inLobby`, to lobby members.
- `lobby_join`: more than `MAX_LOBBY_MEMBERS` gives `error rate_limited` with `retryAfterMs` 60000. Send `lobby_state` (members' presence, backlog minus senders blocked either way), broadcast `lobby_member joined: true` once per identity. `lobby_leave` and the last lobby connection closing broadcast `joined: false`.
- `lobby_say`: `not_in_lobby`, chat bucket (`rate_limited`), sanitize (reason as code). Message `{ id: 'm_' + 12 random base64url chars, from, to: null, text: sanitized, at: Date.now() }`, push to backlog (max 30), send `lobby_msg` to every lobby connection not blocked either way (including the sender's own connections), `ack`.
- `dm`: guest sender or target → `guest_forbidden`; unknown target `not_found`; not mutual contacts `not_contact`; chat bucket; sanitize; blocked either way → `ack` and drop; target offline → `offline`; else `dm_msg` to all target connections and all sender connections, `ack`.
- `nudge`: self → `bad_request`; target not online `offline`; neither mutual contacts nor both `inLobby` → `not_contact`; blocked either way or target `allowNudges` false → `nudges_disabled`; target busy → `busy`; cooldown → `cooldown` + `retryAfterMs`; else `nudge_in { from, via }` to all target connections, `ack`.
- `search`: guest → `guest_forbidden`; query must match `^[a-z0-9_]{2,20}$` (`bad_request`); search bucket; results via `store.searchable(prefix, 20)` minus self and users who blocked the searcher, with live presence (`offline` when not connected).
- `contact_add`: guests forbidden; unknown `not_found`; self `bad_request`; contact bucket; already contacts → `ack`; blocked by target → `ack` (silent); our handle already in target's requests or target in ours → make mutual, send `contacts` to both; contact count at 200 → `contact_limit`; else add to target `requestsIn` (dedupe), send `contact_request` to target, `ack`.
- `contact_respond`: handle must be in own `requestsIn` (`not_found`); remove it; on accept add both ways (limit check), send `contacts` to both and `presence` of each to the other.
- `contact_remove`: remove both ways, send `contacts` to both. `block`: add (max 200), remove contacts and requests both ways, send `contacts` to both. `unblock`: remove, send `contacts` to self.
- Identity's last connection closes: broadcast `presence` with `offline`, lobby leave.

## Logging

`log(level, event, fields)` writes `{"t":<ms>,"lvl":"info","ev":"conn_open","ip":"<hash>","n":<count>}` to stdout. Events: `listening` (port), `conn_open`, `conn_close` (code), `hello_ok` (guest bool), `hello_error` (code), `bad_frame`, `rate_close`, `slow_consumer`, `store_corrupt`, `store_write_failed`, `uncaught`. Never text, personal messages, handles of DM partners, or raw IPs. `uncaughtException` logs `uncaught` at error, then exits 1 (Docker restart policy brings it back); `unhandledRejection` logs and continues.

## Build and Docker

`build.mjs`: `typecheck()`, then `bundle({ entryPoints: ['src/main.ts'], outfile: 'dist/server.cjs', platform: 'node', format: 'cjs', target: 'node22', external: ['bufferutil', 'utf-8-validate'] })`.

`apps/relay/Dockerfile` (build context = repo root):

```dockerfile
FROM node:24-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json tsconfig.base.json ./
COPY scripts ./scripts
COPY packages ./packages
COPY apps ./apps
RUN npm ci --ignore-scripts
RUN npm run build -w packages/protocol && npm run build -w packages/ui && npm run build -w apps/showcase && npm run build -w apps/relay
FROM node:24-alpine
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 SHOWCASE_DIR=/app/public RELAY_DATA_DIR=/data
WORKDIR /app
COPY --from=build /repo/apps/relay/dist/server.cjs ./server.cjs
COPY --from=build /repo/apps/showcase/dist ./public
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.cjs"]
```

`/.dockerignore`: `**/node_modules`, `**/dist`, `.git`, `.worktrees`, `.agents`, `**/.data`, `*.vsix`, `coverage`. `apps/relay/README.md` documents `docker run -d --restart unless-stopped -p 8080:8080 -v klm-data:/data kiro-live-messenger-relay:1.0.0` behind a TLS reverse proxy that forwards `wss://livemessenger.flownie.com/ws` with `TRUST_PROXY=1`.

## Net client files (`packages/net-client/src/`)

| File | Exports |
| --- | --- |
| `identity.ts` | `StoredIdentity { publicKey; privateKeyPkcs8; handle: string \| null }`, `IdentityStore`, `generateIdentity()`, `signChallenge(identity, nonce, handle)`, `isStoredIdentity(x)` |
| `socket.ts` | `SocketLike` (`send`, `close`, `onopen`, `onmessage`, `onclose`, `onerror`), `createWsSocket(url)` |
| `backoff.ts` | `backoffDelay(attempt, random)` = `min(60000, 1000 * 2 ** attempt) * (0.5 + random() / 2)` |
| `outbound.ts` | `OutboundGuard` (chat bucket, Nudge `CooldownMap`, search and contact buckets) with `prepareChat`, `prepareNudge`, `prepareSearch`, `prepareContact` returning `{ ok: true, value } \| { ok: false, code: NoticeCode, retryAfterMs }` |
| `url.ts` | `validateServerUrl(url)` |
| `client.ts` | `RelayClient` |
| `index.ts` | barrel |

Keys: `generateKeyPairSync('ed25519')`; `publicKey` is the JWK `x` (base64url, 43 chars); `privateKeyPkcs8` is `export({ format: 'der', type: 'pkcs8' })` as base64url. `signChallenge` uses `crypto.sign(null, Buffer.from(authMessage(nonce, handle)), createPrivateKey({ key, format: 'der', type: 'pkcs8' }))`.

`createWsSocket(url)` returns `new WebSocket(url, { handshakeTimeout: 10000, maxPayload: MAX_SERVER_FRAME_BYTES, perMessageDeflate: false, headers: { 'User-Agent': 'kiro-live-messenger/1.0.0' } })` from `ws`.

```ts
interface RelayClientOptions { url: string; version: string; identityStore: IdentityStore;
  createSocket(url: string): SocketLike; now(): number; random(): number;
  setTimeout(fn, ms): unknown; clearTimeout(handle): void }
interface ConnectParams { handle: string; status: PresenceStatus; pm: string; prefs: { searchable: boolean; allowNudges: boolean } }
type RelayClientEvent =
  | { type: 'state'; state: ConnectionState; handle: string | null; lastError: NoticeCode | null }
  | { type: 'frame'; frame: ServerFrame }                   // every valid frame after welcome, plus welcome
  | { type: 'notice'; level: 'info' | 'error'; code: NoticeCode; retryAfterMs: number | null };
class RelayClient {
  on(listener: (e: RelayClientEvent) => void): () => void;
  connect(params: ConnectParams): Promise<void>; disconnect(): void;
  setStatus(status: PresenceStatus, pm: string): void; setPrefs(p): void;
  joinLobby(): void; leaveLobby(): void;
  sayLobby(text: string): boolean; sendDm(to: string, text: string): boolean; nudge(to: string): boolean;
  search(query: string): boolean; addContact(h): boolean; respondContact(h, accept): boolean;
  removeContact(h): void; block(h): void; unblock(h): void;
  searchQuery(id: string): string;   // for serverFrameToWebview
}
```

`connect`: `validateServerUrl` (else state `error`, `invalid_server_url`, no socket); load identity or generate and save one; state `connecting`; open the socket. On `challenge` sign and send `hello` (`client: 'extension'`). On `welcome`: state `connected`, reset attempts, save the handle into the store, re-send `lobby_join` if wanted, emit the frame. On `hello_error`: the fatal codes of requirement 22 set state `error` and stop; `too_many_connections` retries after 60 s; `hello_timeout` retries with backoff. Unexpected close or 10 s without a challenge: state `reconnecting`, timer `backoffDelay(attempt++)`. `disconnect()` cancels timers, closes with 1000 and sets `disabled`. Methods returning `boolean` emit a `notice` and return false when `OutboundGuard` refuses or when not connected (`connection_lost`). Each sent frame gets an id `c<counter base36>`; `error` frames are emitted as notices; server frames are parsed with `parseServerFrame`, invalid ones are dropped silently.

## Error handling summary

| Operation | Failure | Recoverable | Caller receives | Logged |
| --- | --- | --- | --- | --- |
| Relay config | bad env | fatal | exit 1 | stderr one line |
| Relay upgrade | bad path/origin/IP limit | yes | HTTP 404/403/429, socket destroyed | info `conn_refused` with reason |
| Relay frame | invalid / rate | yes then fatal for the connection | `error bad_request`, then close 1008 | warn `bad_frame` / `rate_close` |
| Relay hello | auth failure | fatal for the connection | `hello_error code`, close 4000 | info `hello_error` |
| Relay feature | rule refused | yes | `error code retryAfterMs` | none |
| Store write | fs error | yes | nothing (in-memory state continues) | warn `store_write_failed` |
| Client URL | not wss / local ws | fatal until settings change | state `error`, `invalid_server_url` | extension logs warn |
| Client socket | close/error | yes | state `reconnecting` | extension logs info |
| Client identity store | load/save throws | yes | state `error` with `connection_lost` | extension logs warn |

## Invariants and ownership

- Limits: the relay is the authority (server state and protocol functions); the client mirrors them only for feedback.
- Privacy: net-client exposes no API that accepts crew data; the relay never stores or logs text; the `net-privacy` audit blocks crew-core imports and private identifiers.
- Identity binding (one key, one handle): owned by the relay store, checked at every hello.

## Testing

Unit: `config.test.ts`, `static.test.ts` (traversal cases), `auth.test.ts` (real keys from net-client), hub rule tests with fake connections (`lobby.test.ts`, `direct.test.ts`, `nudge.test.ts`, `contacts.test.ts`), `fileStore.test.ts` (temp dir, corrupt file). Integration (`apps/relay/test/e2e/*.test.ts`): `startRelay({ port: 0, host: '127.0.0.1', dataDir: tmp, showcaseDir: fixture })`, clients from `@kiro-live-messenger/net-client` with a memory `IdentityStore`, plus raw `ws` clients for malformed input and origin checks. net-client unit tests: `identity.test.ts`, `backoff.test.ts`, `outbound.test.ts`, `url.test.ts`, `client.test.ts` with a fake `SocketLike` and fake timers.
