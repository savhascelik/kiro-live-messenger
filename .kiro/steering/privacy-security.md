---
inclusion: always
---

# Privacy and security rules

## Never leak user data

- Code, prompts, file names, file paths, workspace names, tool names, tool input/output and stream records never leave the machine. The only data the extension ever sends to the relay is: the `@handle`, the Ed25519 public key and challenge signature, the presence status enum (`online` or `busy`), the user-typed personal message, user-typed chat text, and target handles for contacts, nudges and blocks.
- `packages/net-client` and `apps/relay` never import `@kiro-live-messenger/crew-core` and never use the identifiers `prompt`, `toolName`, `filePath`, `cwd`, `tool_input`, `tool_response`. `npm run audit` enforces this.
- The Extension Host passes only `EffectiveStatus` from crew-core to the network layer. Crew data reaches only the local webview.
- Logs (extension output channel and relay stdout) never contain prompt text, chat text, personal messages, file paths or raw IP addresses. Relay logs use a truncated SHA-256 of the IP.

## Recorder data minimization

The recorder stores the redacted prompt (max 500 chars) only for user prompts, `null` for workflow and orchestrator prompts, and never stores `tool_input` or `tool_response`. File paths are stored as basenames. Secret redaction runs before anything is written.

## Network is opt-in

- `kiroLiveMessenger.network.enabled` defaults to `false`. While false, the extension opens no socket, does no DNS lookup and sends nothing.
- Enabling it requires a modal consent that names the server URL and the exact data sent.
- Directory search visibility (`network.searchable`) and remote Nudges (`network.allowNudges`) default to `false`.
- `Appear Offline` means disconnected, not invisible.

## WebSocket placement

The WebSocket client runs only in the Extension Host (`packages/net-client`, used by `apps/extension`). The webview has no network access and talks to the host only through type-guarded `postMessage`. The only browser WebSocket in the repo is the showcase lobby client `apps/showcase/src/lobby/lobbyClient.ts`, which connects to its own origin.

## Limits (shared constants in `packages/protocol/src/limits.ts`)

Plain text chat max 280 code points; personal message max 80; chat rate 5 burst then 1 per 2 s; Nudge cooldown 30 s per sender and target; max frame 4 KB; handles `^[a-z0-9_]{3,20}$`. The relay enforces every limit; the client enforces the same limits for fast feedback. The relay is the authority.

## Protections

Users can disable Nudges, block a handle (drops its chat, DMs, nudges and contact requests without telling the sender), and remove contacts. Busy users never receive Nudges. Guests (web visitors) are lobby-only.

## Secrets

The Ed25519 private key lives only in VS Code `SecretStorage`. No secrets in code, logs, settings or the repo.
