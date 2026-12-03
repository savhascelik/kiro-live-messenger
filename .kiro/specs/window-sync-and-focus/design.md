# Design: window sync, local Crew prompts and per-window focus

## How this iteration was built

1. **Kiro CLI iteration.** The features were prototyped in two commits from a Kiro CLI session, with tests written alongside: single-step sign-in, Online Developers directory, window leader, open-window registry, local prompt inbox, Crew prompt box, per-window focus shield and the new Nudge envelope.
2. **Kiro IDE audit.** The result was then reviewed in Kiro IDE against the steering rules (250-line limit, privacy, Windows paths, hook contract) and this spec was written from the code. The audit fixed the issues listed under "Audit fixes" and added tests for each.
3. **Seal.** `npm run verify`, `npm run package` and `verify-vsix` close the release.

## Files

| Area | File | Role |
| --- | --- | --- |
| Relay | `apps/relay/src/hub/directory.ts` | `directoryFor`, `sendDirectory`, `broadcastDirectory`, `createDirectoryScheduler(ctx, everyMs)` |
| Crew core | `packages/crew-core/src/windows/registry.ts` | `WindowRegistry` heartbeat (8 s), `readOpenWindows` (25 s stale) |
| Crew core | `packages/crew-core/src/ipc/inbox.ts` | `appendInboxEntry`, `InboxTailer` |
| Crew core | `packages/crew-core/src/fsAtomic.ts` | `writeFileAtomic`, `pruneTempFiles` |
| Extension | `apps/extension/src/net/windowLeader.ts` | leader record in `active-window.json` |
| Extension | `apps/extension/src/crew/crewDispatch.ts` | prompt routing, inbox replies, CLI replies |
| Extension | `apps/extension/src/crew/kiroChat.ts` | `openKiroChatInput(commands, text)` |
| Extension | `apps/extension/src/crew/kiroCliLocate.ts` | `kiroCliCandidates`, `locateKiroCli`, `realFile`, `isSignedIn` |
| Extension | `apps/extension/src/crew/kiroCliRunner.ts` | `spawnCapped`, `createKiroCliRunner` |
| UI | `packages/ui/src/components/net/useAutoChatLock.ts` | Auto-mode lock with the 6 s grace (`FOCUS_SHIELD_GRACE_MS`) |
| UI | `packages/ui/src/components/net/SignInCard.tsx`, `OnlineDirectory.tsx`, `crew/CrewChatView.tsx` | sign-in, directory, Crew prompt box |

All local files live under `~/.kiro/kiro-live-messenger/` (`windows/`, `inbox/`, `active-window.json`), next to the product's own `stream/`. Tests pass a temp home.

## Window coordination

- **Registry.** Each window writes `{ id, cwd, cwdKey, name, updatedAt }`. `CrewModel.setOpenWindows` turns entries into window buddies, so an open window shows up before its first hook event. The folder is watched with `createFileSystemWatcher` and polled every second as a fallback.
- **Leader.** The focused window claims; a heartbeat renews the claim every 25 s; a record older than 60 s can be taken by any window. `NetAlerts` asks `isLeader()` first, so two open windows never both pop a notification.
- **Inbox.** One JSONL file per target window, named from a slug plus a SHA-256 prefix of its `cwdKey`. Entries are `prompt` (max 1000 chars) or `ack` (max 400), secret-redacted before writing. The target replies with an `ack` that lands in the sender's inbox.

## Local Crew prompt delivery

`CrewDispatch.sendPrompt(buddy, text, mode)`:

- `chat` for its own window → `openKiroChatInput`; for another window → inbox entry; the receiving window runs `openKiroChatInput` and acks.
- `openKiroChatInput` reads `vscode.commands.getCommands(true)`. With `kiroAgent.focusChatInput` (Kiro IDE agent; its handler accepts `{ prompt, clear, newSession, submit }`) it fills and focuses the Kiro chat with `submit: false`. Without it, `workbench.action.chat.open` with `isPartialQuery: true`. Otherwise it rejects and the dispatcher copies the prompt to the clipboard with an information message. Nothing is ever submitted automatically.
- `cli` → `kiroCliRunner(cwd, text, 30000)`.

## Kiro CLI bridge

1. `locateKiroCli()` walks PATH (quoted entries unwrapped, relative entries ignored), then `%LOCALAPPDATA%\Kiro-Cli`, `%LOCALAPPDATA%\Programs\Kiro-Cli`, `%LOCALAPPDATA%\Programs\kiro-cli`, `~\.local\bin`, `~\.kiro\bin` (macOS/Linux: `~/.local/bin`, `~/.kiro/bin`, `/usr/local/bin`, `/opt/homebrew/bin`). Each candidate goes through `fs.realpathSync.native` and must be a regular file. On Windows only `kiro-cli.exe` qualifies.
2. `whoami --format json` (8 s timeout, no stdin) must exit 0 with `accountType` or `provider`; the result is cached for 5 min when signed in and 30 s when not. `login` and `chat --list-models` are never run.
3. `chat --no-interactive --trust-tools=` runs with `shell: false`, `windowsHide`, stderr ignored (an unread stderr pipe could otherwise block the child), stdout capped at 16 KB, ANSI stripped, reply cut to 4000 chars, `KIRO_LIVE_MESSENGER_INTERNAL=1` so the recorder ignores the CLI session, and `NO_COLOR=1`.

## Per-window Auto Focus Shield

`StatusService` publishes `windowRunning` for this window's own session. The reducer sets `unlockGraceUntil = at + 6000` when it turns false; `useAutoChatLock` re-renders once at the deadline. Only mode `auto` locks.

## Audit fixes

| Finding | Fix |
| --- | --- |
| A reader deleted any unparsable window file, so a live window disappeared when its heartbeat was read mid-write | atomic writes; unparsable files removed only after 25 s; stale `*.tmp` pruned |
| After an inbox cap, the tailer reset its offset and re-delivered old prompts still in the file | `start()` remembers every id already present; capacity 500 ids |
| `active-window.json` was written in place; a torn read let another window claim leadership | atomic write |
| Every status change rebuilt every user's directory (O(n²) per frame) | one-per-second leading/trailing scheduler, immediate directory for new sign-ins |
| CLI spawned bare `kiro-cli` (missed the standard Windows install folder, no auth check, unread stderr pipe) | locator, whoami gate with cache, stderr ignored, typed failure messages |
| "Send to Kiro Window" called a generic command blindly | `getCommands` check, Kiro's `kiroAgent.focusChatInput` first, clipboard fallback |
| CLI target folder accepted any existing path | must be a directory |
