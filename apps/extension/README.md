# Kiro Live Messenger

A retro desktop-messenger side panel for Kiro, inspired by mid-2000s desktop messengers. Your open Kiro windows and workflow subagents show up as live buddies you can send prompts to, and opt-in private contacts let you chat 1:1 and Nudge other developers while Kiro works.

Website and live demo: https://livemessenger.flownie.com

## Features

- **Local Kiro Crew (offline, on by default).** Each open Kiro window ("Kiro @ folder") and each background workflow or subagent session is its own buddy. Running tools flow into the personal message and a typing indicator. A failing test shakes the panel with a Nudge. When Kiro stops, a summary card lists the tools and files touched.
- **Crew prompts.** Open a window buddy and type a prompt. "Send to Kiro Window" puts it into that window's Kiro chat input (it is never sent for you; if no chat command is available it is copied to the clipboard). "Ask Kiro CLI" runs `kiro-cli chat --no-interactive --trust-tools=` in that folder, only in a trusted workspace and only after `kiro-cli whoami` shows you are signed in. The extension looks for `kiro-cli` on PATH and in the standard per-user folders and never starts a login.
- **Demo Mode.** A built-in demo crew for people who have not installed the hook.
- **Private contacts (opt-in).** Sign in in one step with an @handle backed by a locally generated Ed25519 key (no password or email). Find people by @handle or in the Online Developers list (only people who opted in), and once both sides accept, chat 1:1 and Nudge. Strangers cannot message or Nudge you, links are refused, and the relay never stores messages. With several Kiro windows open, one leader window handles alerts: it reveals the panel, or shows an IDE notification that opens the chat when the window is not focused.
- **Status modes.** Auto (Open While Kiro Works), Online, Busy and Appear Offline. In Auto, chat and Nudges open while this window's Kiro is working and for 6 seconds after it stops.
- **Procedural art and sound.** Every icon is an original SVG and every sound is synthesized with Web Audio.

## Privacy

- The network is off by default (Appear Offline sends nothing).
- When you turn it on, only your @handle, public key, status, personal message and the chat text you type (280 characters at most) are sent.
- Code, prompts, file names and paths never leave your machine.
- Nudges and Online Developers visibility are off until you enable them.
- Crew prompts, the open-window registry and the prompt inbox stay on this machine under `~/.kiro/kiro-live-messenger/`.

## Settings

| Setting | Default | Purpose |
| --- | --- | --- |
| `kiroLiveMessenger.status.mode` | `auto` | auto, online, busy or offline |
| `kiroLiveMessenger.status.personalMessage` | empty | Personal message shown to accepted contacts |
| `kiroLiveMessenger.network.enabled` | `false` | Connect to the relay |
| `kiroLiveMessenger.network.serverUrl` | `wss://livemessenger.flownie.com/ws` | Relay URL (`ws://` only for localhost) |
| `kiroLiveMessenger.network.searchable` | `false` | Appear in search and the Online Developers list |
| `kiroLiveMessenger.network.allowNudges` | `false` | Let others Nudge you |
| `kiroLiveMessenger.sound.enabled` | `true` | Synthesized sounds |
| `kiroLiveMessenger.notifications.kiroFinished` | `true` | Notify when Kiro finished everywhere |
| `kiroLiveMessenger.demoMode` | `auto` | auto, on or off |

## Commands

Open Messenger, Set Status, Install Kiro Hook, Update Kiro Hook, Remove Kiro Hook, Go Online, Go Offline, Toggle Demo Mode, Reset Identity, Open Website.

## What the hook writes

Nothing is written until you press the install button in the setup card. Installing writes exactly two files:

- `~/.kiro/hooks/kiro-live-messenger.json`
- `~/.kiro/kiro-live-messenger/recorder.mjs`

The recorder appends redacted event lines to `~/.kiro/kiro-live-messenger/stream/<session>.jsonl`. While the extension runs it also keeps `windows/`, `inbox/` and `active-window.json` in the same folder to coordinate open windows. It prints nothing and always exits 0. It needs Node 20 or newer on the PATH.

## Remove

Run "Kiro Live Messenger: Remove Kiro Hook". It deletes the two files above and keeps the stream folder unless you delete it yourself.

## License

MIT. Third-party notices: https://github.com/savhascelik/kiro-live-messenger/blob/main/THIRD_PARTY_NOTICES.md