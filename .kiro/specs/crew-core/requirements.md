# Crew core: requirements

## Summary

`@kiro-live-messenger/crew-core` is the offline engine behind the Local Kiro Crew. It contains the hook recorder (bundled to one `recorder.mjs`), the consented hook installer and remover, the byte-offset stream watcher with pruning, the prompt classifier (user vs workflow vs orchestrator), tool categorization, the crew buddy model, and the Auto status machine that spans every Kiro window on the machine. It is pure Node: no `vscode` import, no network.

## Functional requirements (EARS)

### Recorder
1. WHEN the recorder runs with a trigger argument and a JSON payload on STDIN, THE recorder SHALL append exactly one `StreamRecord` line to `~/.kiro/kiro-live-messenger/stream/<safe session id>.jsonl` and exit 0 without writing to stdout or stderr.
2. IF STDIN is empty, invalid JSON, not received within 3 s, or the trigger is unknown, THEN THE recorder SHALL write nothing and exit 0.
3. WHILE `KIRO_LIVE_MESSENGER_RECORDER_OFF` is `1`, THE recorder SHALL return immediately and exit 0.
4. WHEN the trigger is `UserPromptSubmit`, THE recorder SHALL classify the prompt, store `promptKind`, store a redacted prompt capped at 500 code points only for `user` prompts, store `workflowId` when a `wf_...` id appears, and SHALL NOT store `tool_input` or `tool_response` for any trigger.
5. WHEN the trigger is `PostToolUse` and the tool input command is a test command, THE recorder SHALL store `test: 'pass'` for `Exit Code: 0` and `test: 'fail'` for any other exit code.
6. WHEN the trigger is `PostFileCreate` or `PostFileSave`, THE recorder SHALL store only the basename of `file_path`.
7. THE recorder SHALL complete a typical event in under 250 ms on the development machine.

### Classifier
8. THE classifier SHALL classify prompts starting with `<workflow_prompt>`, `Task:`, "You are running as a workflow step", or "You are a/an/the ... subagent/step", or containing "This step belongs to workflow", as `workflow`.
9. THE classifier SHALL classify prompts starting with "A workflow you launched", "A workflow step sent", "A workflow step", "A subagent", or an XML-like `<workflow_notification>`/`<workflow_status>`/`<workflow_update>` tag, as `orchestrator`.
10. THE classifier SHALL classify every other prompt as `user`.

### Install and remove
11. WHEN install is requested, THE installer SHALL write the hook file `~/.kiro/hooks/kiro-live-messenger.json` with six v1 entries (SessionStart, UserPromptSubmit, PostToolUse, PostFileCreate, PostFileSave, Stop; `timeout: 15`; command `node "<recorder path with forward slashes>" <Trigger>`) and the recorder `~/.kiro/kiro-live-messenger/recorder.mjs`, and create the stream folder.
12. THE installer SHALL write nothing before it is called, and SHALL expose `planInstall(homeDir)` that returns every absolute path the install writes.
13. WHEN remove is requested, THE installer SHALL delete exactly the hook file and the recorder and SHALL report the stream folder it kept.
14. THE installer SHALL report the install status `missing`, `current` or `outdated` by comparing installed bytes with the bundled recorder and the expected hook file.
15. THE node check SHALL report success only when `node --version` returns major version 20 or newer within 5 s.

### Stream watcher
16. WHEN a stream file grows, THE watcher SHALL deliver the new complete lines as parsed records, reading from the last byte offset and buffering a trailing partial line.
17. WHEN the watcher starts, THE watcher SHALL replay files modified within the last hour as `replay = true` and skip older files.
18. THE watcher SHALL resolve the stream folder with `fs.realpathSync.native` before `fs.watch`, SHALL fall back to a 2 s poll, SHALL accept external change notifications, and SHALL NOT create the stream folder.
19. WHEN prune is called, THE pruner SHALL delete stream files older than 7 days and keep at most the 200 newest.

### Crew model
20. THE crew model SHALL show each Kiro window (sessions grouped by normalized `cwd`) as one buddy named `Kiro @ <folder-name>`, and each workflow/subagent session as its own Crew buddy.
21. WHEN a session's first prompt is `workflow`, THE model SHALL mark the session as a subagent; orchestrator prompts SHALL become workflow activity on the window buddy, never a user message.
22. WHILE a session runs (prompt submitted, no Stop yet), THE model SHALL show its buddy online with a live personal message from the last tool and `typing` true for 8 s after each tool event.
23. WHEN a record has `test: 'fail'`, THE model SHALL emit a `nudge` event for that buddy.
24. WHEN a running session stops, THE model SHALL emit a `summary` event with tool counts per category, touched file basenames and test counts for that run.
25. WHILE replaying, THE model SHALL update state but SHALL NOT emit events.

### Status machine
26. WHILE the mode is `auto` and any session on the machine is running, THE status machine SHALL report `online`; otherwise it SHALL report `busy`.
27. WHEN the last running session stops and no session starts within 3 s, THE status machine SHALL emit `allFinished` once and switch Auto to `busy`.
28. WHEN the mode is `online`, `busy` or `offline`, THE status machine SHALL report that mode as the effective status.

## Non-functional requirements

- No `vscode` import and no network modules (`node:net`, `node:http(s)`, `ws`) anywhere in `src/`.
- Tests use a temp home and never touch the real `~/.kiro`.
- All time-based behaviour uses an injected clock.

## Acceptance criteria

1. Spawning the bundled `dist/recorder.mjs` with `HOME`/`USERPROFILE` set to a temp dir and a `PostToolUse` payload appends one line, prints nothing, exits 0.
2. The same spawn with garbage STDIN, with no trigger argument, and with `KIRO_LIVE_MESSENGER_RECORDER_OFF=1` writes nothing and exits 0.
3. A `UserPromptSubmit` with `prompt` "<workflow_prompt>do X" produces `promptKind: 'workflow'` and `prompt: null`; "fix the login bug sk-aaaaaaaaaaaaaaaaaaaaaaaa" produces `promptKind: 'user'` with `[redacted]`.
4. A shell payload with `command: "npm test"` and response ending `Exit Code: 1` records `test: 'fail'`.
5. `installHook` into a temp home creates exactly the three paths from `planInstall`; `removeHook` leaves only the stream folder; `getInstallStatus` returns `missing`, `current`, then `outdated` after the recorder bytes change.
6. Appending half a line, then the rest, delivers one record; truncating a file resets its offset.
7. A scripted record sequence (window prompt, tools, failing test, Stop; subagent brief, tools, Stop) yields the expected snapshot and events `taskStarted`, `nudge`, `summary`, `signedIn`, `workflowActivity`.
8. Status machine with two sessions: Auto stays `online` until both stop, emits `allFinished` exactly once 3 s later, then reports `busy`.
9. `npm run test -w packages/crew-core` and `npm run build -w packages/crew-core` pass.

## Out of scope

- VS Code APIs (file system watcher, notifications, globalState) live in the extension host track.
- CLI-vs-IDE host detection (no verified signal exists); CLI sessions appear as window or subagent buddies by the same rules.
