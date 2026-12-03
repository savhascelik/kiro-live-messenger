# Requirements: window sync, local Crew prompts and per-window focus

## Introduction

This spec formalizes the last iteration of 1.0.0, which was built quickly in a Kiro CLI session and then audited end to end in Kiro IDE. It covers the single-step sign-in, the live Online Developers directory, coordination between open Kiro windows (one leader, a shared open-window registry, a local prompt inbox), the local Crew prompt box with "Send to Kiro Window" and "Ask Kiro CLI", the per-window Auto Focus Shield, and the 11-hit Nudge sound envelope. It adds no features beyond those; it records their behaviour and the fixes made during the IDE audit. It extends `private-contacts` and leaves every rule in `privacy-security.md` and `hook-contract.md` in force.

## Requirements

### Sign-in and directory

1. WHEN network is enabled and no handle is stored, THE panel SHALL show one `SignInCard` that collects the @handle, directory visibility and Nudge permission and posts a single `net/signIn`.
2. WHILE a user opted into "Show me in Online Developers list", THE relay SHALL list them in the live directory of other online users, at most 40 entries per viewer, excluding the viewer, the viewer's contacts and anyone blocked either way.
3. THE relay SHALL rebuild directories at most once per second, sending the first change at once and coalescing the rest of a burst into one trailing broadcast; a newly signed-in user SHALL receive their own directory immediately.

### Open windows

4. WHILE a Kiro window is open, THE extension SHALL write a heartbeat file to `~/.kiro/kiro-live-messenger/windows/<id>.json` every 8 s and remove it on dispose; readers SHALL drop entries older than 25 s.
5. THE registry SHALL write heartbeat files atomically (temp file and rename), and a reader SHALL delete an unparsable file only when it is older than 25 s, so a live window is never removed because its file was read mid-write.
6. ACROSS open windows, THE extension SHALL keep one leader in `~/.kiro/kiro-live-messenger/active-window.json` (focused window claims, stale after 60 s), written atomically; ONLY the leader SHALL raise IDE notifications or reveal the panel for network events.

### Local Crew prompts

7. WHEN the user sends a prompt from a Crew window buddy with "Send to Kiro Window", THE extension SHALL deliver it to that window: directly for its own window, otherwise as one redacted line in the target's inbox `~/.kiro/kiro-live-messenger/inbox/<slug>-<hash>.jsonl` (capped at 60 lines, rewritten atomically to the newest 30).
8. WHEN a window starts tailing its inbox, THE tailer SHALL remember every id already in the file, so a later cap or rewrite never delivers an old prompt again.
9. WHEN a prompt is delivered to a window, THE extension SHALL put it into the chat input without sending it: it SHALL use `kiroAgent.focusChatInput` with `submit: false` when `vscode.commands.getCommands` lists it, else `workbench.action.chat.open` with `isPartialQuery: true`, else copy the prompt to the clipboard and tell the user to paste it.
10. WHEN the user chooses "Ask Kiro CLI", THE extension SHALL require a trusted workspace and an existing target folder, locate `kiro-cli` on PATH or in the standard per-user folders (on Windows only `kiro-cli.exe`, resolved with `fs.realpathSync.native`), confirm a signed-in account with `kiro-cli whoami --format json`, and only then run `kiro-cli chat --no-interactive --trust-tools=` with the prompt on stdin, no shell, a 30 s timeout and our recorder switched off.
11. THE extension SHALL never run `kiro-cli login`; IF the CLI is missing, signed out, silent or times out, THEN THE Crew chat SHALL show a specific explanation and suggest "Send to Kiro Window".
12. Local prompts, inbox files, the registry and CLI replies SHALL never reach the relay.

### Per-window Auto Focus Shield

13. WHILE the status mode is Auto, THE 1:1 chat and Nudge actions SHALL be open only while this window's own Kiro session runs a prompt, and for 6 s after it stops; otherwise THE chat SHALL show the focus shield lock.
14. WHEN the mode is Online, Busy or Appear Offline, THE lock SHALL not apply.

### Nudge sound

15. THE Nudge sound SHALL be an 11-hit percussive rattle over 0.45 s as specified in `retro-art-audio.md`, peak gain at most 0.25.

## Acceptance criteria

1. `apps/relay/test/hub.test.ts` covers the directory filters; `hub-safety.test.ts` proves the broadcast throttle (one leading, one trailing broadcast for a burst of 20 status changes).
2. `packages/crew-core/test/windowsAndInbox.test.ts` covers registry presence, pruning and inbox redaction; `syncRaces.test.ts` proves that a half-written live file survives, writes leave no temp files, and capping never replays old prompts.
3. `apps/extension/test/kiroCli.test.ts` covers candidate paths, real-path resolution, the whoami gate and cache, timeout and empty answers, that `login` is never spawned, and the chat command order with clipboard fallback.
4. `apps/extension/test/windowLeader.test.ts`, `alerts.test.ts` and `crewService.test.ts` cover leadership, leader-only alerts and prompt dispatch between two windows.
5. `npm run verify`, `npm run package` and `scripts/release/verify-vsix.mjs` pass and no source file reaches 250 lines.

## Out of scope

- Auto-submitting prompts in another window, running Kiro CLI with trusted tools, syncing prompts over the network, new UI features.
