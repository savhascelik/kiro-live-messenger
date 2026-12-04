# Kiro Live Messenger relay

Lightweight Node WebSocket relay for private 1:1 contacts (requests, chat and Nudges between accepted contacts only; there is no public room). It also serves the built web showcase over HTTP. All limits are enforced here; nothing but handles, public keys, preferences and contact lists is stored, and message text is never persisted or logged.

## Run with Docker

Build from the repository root:

```sh
docker build -f apps/relay/Dockerfile -t kiro-live-messenger-relay:1.0.0 .
docker run -d --restart unless-stopped -p 8080:8080 -v klm-data:/data kiro-live-messenger-relay:1.0.0
```

Put it behind a TLS reverse proxy that forwards `wss://livemessenger.flownie.com/ws` (and the HTTP site) to port 8080, and set `TRUST_PROXY=1` so the client IP comes from the rightmost `X-Forwarded-For` entry, which the proxy must append (never forward a client-supplied header unchanged without appending).

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | HTTP and WebSocket port |
| `HOST` | `0.0.0.0` | Bind address |
| `SHOWCASE_DIR` | `./public` | Built showcase served for `GET`/`HEAD` |
| `RELAY_DATA_DIR` | `./.data` | Holds `users.json` (handles, keys, prefs, contacts, blocks) |
| `ALLOWED_ORIGINS` | `https://livemessenger.flownie.com,http://localhost:8080,http://127.0.0.1:8080` | Origins allowed to open `/ws`; also used for the CSP `connect-src` |
| `TRUST_PROXY` | `0` | `1` reads the client IP from `CF-Connecting-IP` (Cloudflare), else the rightmost `X-Forwarded-For` entry |
| `REQUIRE_CLIENT_AGENT` | `0` | `1` refuses `/ws` requests without an `Origin` unless the `User-Agent` starts with `kiro-live-messenger/` |
| `LOG_LEVEL` | `info` | `info`, `warn` or `error` |

An invalid value prints `config error: <VAR> <reason>` and exits with code 1.

## Endpoints

- `GET /healthz` returns `{"ok":true,"connections":<n>}`.
- `GET /*` serves the showcase.
- `/ws` is the WebSocket endpoint (frames up to 4 KB, at most 24 connections per IP).

## Local development

```sh
npm run build -w packages/protocol && npm run build -w apps/relay
SHOWCASE_DIR=../showcase/dist RELAY_DATA_DIR=.data node apps/relay/dist/server.cjs
```