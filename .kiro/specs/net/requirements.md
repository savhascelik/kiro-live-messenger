# Net (relay + Extension Host client): requirements

## Summary

The net track builds two things. `apps/relay` is a lightweight, Docker-deployable Node WebSocket relay served at `wss://livemessenger.flownie.com/ws` that also serves the built web showcase over HTTP and enforces every limit and protection server-side. `packages/net-client` is the library the Extension Host uses to talk to that relay: Ed25519 identity and `@handle` claim with `node:crypto`, a reconnecting WebSocket client, the outbound sanitizer and client-side limits. Neither part ever handles code, prompts, file paths or other local Kiro data.

## Functional requirements (EARS)

### Relay: transport
1. THE relay SHALL serve HTTP on `PORT` (default 8080), answer `GET /healthz` with `200 {"ok":true}`, serve files from `SHOWCASE_DIR` for `GET`/`HEAD`, and answer other methods with 405.
2. THE static server SHALL reject path traversal, dotfiles and paths outside `SHOWCASE_DIR` with 404, serve `index.html` for `/`, and send CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and `Permissions-Policy` headers.
3. THE relay SHALL accept WebSocket upgrades only on `/ws`, only from origins in `ALLOWED_ORIGINS` or without an `Origin` header, with at most 8 concurrent connections and 10 new connections per minute burst per client IP, and a maximum incoming frame of 4096 bytes.
4. WHEN a connection opens, THE relay SHALL send a `challenge` with a fresh 32-byte nonce, and IF no valid `hello` arrives within 10 s, THEN THE relay SHALL close the connection.
5. IF a client sends 3 invalid frames, a binary frame, exceeds the frame rate, or a frame before `hello`, THEN THE relay SHALL close the connection with code 1008.

### Relay: identity
6. WHEN a `hello` with key auth arrives, THE relay SHALL verify the Ed25519 signature over `authMessage(nonce, handle)`, and SHALL bind a new handle to the public key on first use.
7. IF the handle is invalid, reserved, bound to another key, or the key is bound to another handle, THEN THE relay SHALL send `hello_error` with the matching code and close the connection.
8. WHEN a `hello` with guest auth arrives, THE relay SHALL assign an unused `guest_xxxx` handle that is never persisted and is lobby-only.
9. THE relay SHALL allow at most 4 concurrent connections per identity and fan out every delivery to all of them.

### Relay: features and protections
10. WHEN a user joins the lobby, THE relay SHALL send the member list and the last 30 lobby messages (minus blocked senders) and announce the join to other members.
11. WHEN a lobby or direct message arrives, THE relay SHALL apply the chat rate limit (5 burst, 1 per 2 s per identity) and `sanitizeChatText`, and SHALL refuse with `rate_limited`, `empty`, `too_long` or `looks_like_code` as appropriate.
12. THE relay SHALL deliver direct messages only between mutual contacts who are both registered (not guests) and SHALL silently drop messages between users where either blocked the other.
13. WHEN a Nudge arrives, THE relay SHALL deliver it only if sender and target are mutual contacts or both in the lobby, the target is online and not busy, the target allows Nudges, neither blocked the other, and 30 s have passed since the same sender nudged the same target; otherwise it SHALL answer with `not_contact`, `offline`, `busy`, `nudges_disabled` (also used for blocks) or `cooldown` with `retryAfterMs`.
14. THE relay SHALL list only users with `searchable` true in directory search (prefix match, 2-20 chars, max 20 results, 5 burst then 1 per 6 s), excluding users who blocked the searcher.
15. THE relay SHALL support contact requests (with silent drop when blocked, auto-accept when both requested), accept/decline, removal, block and unblock, with at most 200 contacts per user.
16. THE relay SHALL broadcast presence changes (status, personal message, allowNudges) to online mutual contacts and lobby members, and `offline` when the last connection of an identity closes.
17. THE relay SHALL persist registered users (handle, public key, prefs, contacts, pending requests, blocks) to `RELAY_DATA_DIR/users.json` with atomic writes and SHALL NOT persist any message text.
18. THE relay SHALL log JSON lines without message text, personal messages or raw IP addresses.

### Net client
19. THE net client SHALL generate an Ed25519 keypair with `node:crypto`, keep it behind an injected `IdentityStore`, and sign the server challenge for the chosen handle.
20. THE net client SHALL connect only to `wss://` URLs, or `ws://` on `localhost`/`127.0.0.1`, and SHALL report `invalid_server_url` otherwise without opening a socket.
21. WHEN the connection drops unexpectedly, THE net client SHALL reconnect with exponential backoff from 1 s to 60 s with jitter, then rejoin the lobby if it was joined and resend its status.
22. IF the relay answers `hello_error` with `handle_taken`, `handle_invalid`, `handle_reserved`, `key_has_other_handle`, `bad_signature` or `bad_version`, THEN THE net client SHALL stop reconnecting and report the code.
23. THE net client SHALL apply the same sanitizer and the same chat, Nudge cooldown, search and contact limits as the relay before sending, and SHALL report refusals as `NoticeCode` with `retryAfterMs`.
24. THE net client SHALL send a ping every 25 s and reconnect when nothing arrives for 70 s.
25. THE net client public API SHALL accept only handles, the presence status enum, user-typed text and booleans; it SHALL have no API that accepts crew data.

## Non-functional requirements

- Relay start-up under 1 s; idle memory under 80 MB; one process, no database.
- Runtime image `node:24-alpine`, non-root user, no `node_modules` at runtime (single bundled `server.cjs`).
- No `@kiro-live-messenger/crew-core` import and no private-data identifiers in `packages/net-client/src` or `apps/relay/src` (audit rule `net-privacy`).

## Acceptance criteria

1. Integration tests start the relay on `127.0.0.1:0` with a temp data dir and use `net-client` to: claim a handle, reconnect with the same key, fail with `handle_taken` from a different key, and fail with `bad_signature` for a forged signature.
2. Two clients in the lobby exchange a message; a third client that blocked the sender does not receive it.
3. A 281-code-point message, a code block and a sixth message within 1 s are refused with `too_long`, `looks_like_code` and `rate_limited`.
4. A Nudge to a lobby member who allows Nudges is delivered; a second within 30 s gets `cooldown` with `retryAfterMs > 0`; Nudges to a busy user or a user with Nudges off are refused.
5. A guest can join the lobby, chat and Nudge, and gets `guest_forbidden` for DMs, search and contact requests.
6. Search finds only searchable users.
7. `GET /../package.json` returns 404; `GET /` returns the showcase `index.html` with a CSP header; an upgrade from `Origin: https://evil.example` is refused.
8. After restart with the same data dir, a registered handle is still bound to its key.
9. `docker build -f apps/relay/Dockerfile .` succeeds (or the Dockerfile is validated when Docker cannot build), and the container answers `/healthz`.
10. `npm run test` and `npm run build` pass for `-w packages/net-client` and `-w apps/relay`.

## Out of scope

- TLS termination (done by the hosting reverse proxy), horizontal scaling, message history persistence, moderation tools, account recovery, browser Ed25519 identities (web visitors are guests).
