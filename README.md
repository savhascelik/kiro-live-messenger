# Kiro Live Messenger

A retro desktop-messenger side panel for Kiro, inspired by mid-2000s desktop messengers. Your open Kiro windows and workflow subagents show up as buddies you can send prompts to, and opt-in private contacts let you chat 1:1 and Nudge other developers while Kiro works.

Live showcase: https://livemessenger.flownie.com

## Groups

- **Local Kiro Crew** (offline, default): every open Kiro window and every workflow subagent session is a buddy with live status, a typing indicator, a Nudge on failing tests and a summary card on Stop. Open a window buddy to send it a prompt: "Send to Kiro Window" fills that window's Kiro chat input without sending it, and "Ask Kiro CLI" answers with `kiro-cli` when it is installed and signed in.
- **Private contacts** (opt-in): one-step sign-in with an @handle backed by an Ed25519 key, an optional Online Developers list, mutual contact requests, and 1:1 chat and Nudges between accepted contacts only. Links are refused and messages are never stored.

## Status

Auto (Open While Kiro Works), Online, Busy and Appear Offline. In Auto, chat and Nudges open while this window's Kiro is working and for 6 seconds after it stops; the rest of the time the focus shield is up. With several Kiro windows open, one leader window handles notifications.

## Privacy

The network is off by default. When enabled, only your @handle, public key, status, personal message and the chat text you send to accepted contacts (280 characters at most) are sent. Code, prompts, file names and paths never leave your machine; Crew prompts, the window registry and the prompt inbox stay in `~/.kiro/kiro-live-messenger/`. The relay enforces the rate limits, the 30 s Nudge cooldown, Nudge opt-out and blocking.

## Install

Install from Open VSX: https://open-vsx.org/extension/savhascelik/kiro-live-messenger (search "Kiro Live Messenger" in the Kiro Extensions view), or download `kiro-live-messenger-1.0.0.vsix` and run "Extensions: Install from VSIX..." in Kiro.

## Development

Requires Node 24 and npm 11.

```text
npm ci
npm run verify      # typecheck, test, audit, build
npm run package     # builds kiro-live-messenger-1.0.0.vsix at the repo root
```

Release scripts live in `scripts/release/`. Specs and steering rules are in `.kiro/`; `.kiro/specs/window-sync-and-focus/` records how the last iteration was prototyped with Kiro CLI and then audited in Kiro IDE.

## Relay

`apps/relay` is a small Node WebSocket server that also serves the web showcase. Build the image with `npm run docker:build`, then run it with `docker run -p 8080:8080 -v klm-data:/data kiro-live-messenger-relay:1.0.0`. It answers `GET /healthz` and serves the WebSocket at `/ws`.

## License

MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.

An independent, open-source community extension built for Kiro IDE — not affiliated with or endorsed by AWS.
