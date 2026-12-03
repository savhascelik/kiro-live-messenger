---
inclusion: always
---

# Product: Kiro Live Messenger 1.0.0

Kiro Live Messenger is a standalone Kiro IDE extension plus a web showcase. It brings back the feel of a mid-2000s desktop messenger (Luna/Aero style, buddy list, personal messages, "typing...", Nudge shakes) inside an Activity Bar side panel. All art and sound are our own.

## Two buddy groups

- **Kiro Crew (local, default on, 100% offline).** Every Kiro IDE window shows up as a buddy named `Kiro @ <folder-name>`. Every workflow or subagent session (`sess_...`) shows up as its own Crew buddy. Data comes only from our own global hook and recorder:
  - hook file `~/.kiro/hooks/kiro-live-messenger.json`
  - recorder `~/.kiro/kiro-live-messenger/recorder.mjs`
  - stream `~/.kiro/kiro-live-messenger/stream/<session>.jsonl`
- **Global network (opt-in).** The relay is `wss://livemessenger.flownie.com/ws`. It offers an `@handle` backed by an Ed25519 key, directory search (hidden by default), mutual contact requests, and private 1:1 chat and Nudge between accepted contacts only. There is no public room. Network is off by default (Appear Offline, zero traffic).

## Status modes

`Auto: Open While Kiro Works` (default), `Online`, `Busy`, `Appear Offline`. In Auto mode the user is Available while any local Kiro session runs a prompt (UserPromptSubmit to Stop), and returns to Busy (focus shield) with a notification once every session is done.

## Standalone rule

The product is fully independent. Code, docs, comments, specs and commits never mention, read or depend on any other extension, project, external guide or scratch folder. The extension uses only its own hook file, recorder and stream folder listed above.

## Identity strings

- Shipping manifest name `kiro-live-messenger`, display name `Kiro Live Messenger`, version `1.0.0`, publisher `savhascelik`.
- Repository `https://github.com/savhascelik/kiro-live-messenger.git`, homepage `https://livemessenger.flownie.com`.
- npm scope for workspace packages: `@kiro-live-messenger/*`.
- Configuration and command prefix: `kiroLiveMessenger.`
- UI and marketplace text must not use Microsoft product names or logos. "Inspired by mid-2000s desktop messengers" is the allowed description.
