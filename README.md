# Kiro Live Messenger

A retro desktop-messenger side panel for Kiro, inspired by mid-2000s desktop messengers. Your Kiro windows and workflow subagents show up as buddies, and opt-in private contacts let you chat 1:1 and Nudge other developers while Kiro works.

Live showcase: https://livemessenger.flownie.com

## Groups

- **Local Kiro Crew** (offline, default): each Kiro window and each workflow subagent session is a buddy with live status, a typing indicator, Nudge on failing tests and a summary card on Stop.
- **Private contacts** (opt-in): @handle claimed with an Ed25519 key, directory search (hidden by default), mutual contact requests, and 1:1 chat and Nudges between accepted contacts only. Links are refused and messages are never stored.

## Privacy

The network is off by default. When enabled, only your @handle, public key, status, personal message and chat text (280 characters at most) are sent. Code, prompts, file names and paths never leave your machine. The relay enforces the rate limit, the 30 s Nudge cooldown, Nudge opt-out and blocking.

## Install

Download `kiro-live-messenger-1.0.0.vsix` and run "Extensions: Install from VSIX..." in Kiro.

## Development

Requires Node 24 and npm 11.

```text
npm ci
npm run verify      # typecheck, test, audit, build
npm run package     # builds kiro-live-messenger-1.0.0.vsix at the repo root
```

Release scripts live in `scripts/release/`. Specs and steering rules are in `.kiro/`.

## Relay

`apps/relay` is a small Node WebSocket server that also serves the web showcase. Build the image with `npm run docker:build`, then run it with `docker run -p 8080:8080 -v klm-data:/data kiro-live-messenger-relay:1.0.0`. It answers `GET /healthz` and serves the WebSocket at `/ws`.

## License

MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.