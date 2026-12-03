# Crew core: design

## Overview

Four parts with one direction of data flow: the **recorder** turns a hook payload into one stream line; the **watcher** turns stream files into `StreamRecord[]`; the **crew model** turns records into buddy views and UI events; the **status machine** turns crew activity plus the user's mode into an effective status. The installer and pruner are side tools. Everything takes its environment (home dir, clock, fs functions, process runner) as parameters, so the Extension Host wires real implementations and tests wire fakes. Stack: TypeScript, Node built-ins only, `@kiro-live-messenger/protocol`, esbuild for the recorder bundle, Vitest.

## Files (`packages/crew-core/src/`)

| File | Exports |
| --- | --- |
| `paths.ts` | `messengerPaths(homeDir)` → `{ hooksDir, hookFile, appDir, recorder, streamDir }` (native separators) |
| `classify.ts` | `classifyPrompt(prompt): PromptKind`, `extractWorkflowId(prompt): string \| null` |
| `tools.ts` | `categorizeTool(name): ToolCategory`, `personalMessageFor(input)` |
| `recorder/stdin.ts` | `readStdin(timeoutMs): Promise<string \| null>` |
| `recorder/testDetect.ts` | `detectTest(toolInput, toolResponse): 'pass' \| 'fail' \| undefined` |
| `recorder/record.ts` | `buildRecord(trigger, payload, at, env): StreamRecord \| null`, `appendRecord(homeDir, record): void` |
| `recorder/main.ts` | entry; not exported from `index.ts` |
| `install/hookConfig.ts` | `HOOK_FILE_NAME`, `hookCommand(recorderPath, trigger)`, `buildHookConfig(recorderPath): string` |
| `install/installer.ts` | `planInstall`, `installHook`, `removeHook`, `getInstallStatus` |
| `install/nodeCheck.ts` | `checkNode(run)` |
| `stream/tail.ts` | `FileTailer` |
| `stream/watcher.ts` | `StreamWatcher` |
| `stream/prune.ts` | `pruneStream` |
| `model/session.ts` | `SessionState` type, `applyToSession` |
| `model/buddies.ts` | `buildSnapshot(sessions, now, self)` |
| `model/summary.ts` | run statistics and `toSummary` |
| `model/crewModel.ts` | `CrewModel` |
| `status/statusMachine.ts` | `StatusMachine` |
| `index.ts` | barrel (everything except `recorder/main.ts`) |

`recorder/main.ts` imports only `classify`, `recorder/*` and protocol functions, so the bundle stays small (protocol sets `"sideEffects": false`; esbuild tree-shakes the rest).

## Recorder

`main.ts`: `main().catch(() => {}).finally(() => process.exit(0))`. Steps: return if `process.env.KIRO_LIVE_MESSENGER_RECORDER_OFF === '1'`; take `at = Date.now()`; `trigger = process.argv[2]` must be in `HOOK_TRIGGERS`; `raw = await readStdin(3000)`; `JSON.parse` in try/catch, must be a plain object; `buildRecord`; `appendRecord(os.homedir(), record)`. No `console` calls anywhere in `recorder/`.

`readStdin` collects chunks as UTF-8, resolves on `end`, resolves `null` on `error`, on timeout (and destroys stdin), or beyond 8 MB (an `fs_write` payload carries a whole file).

`buildRecord` rules: `sessionId` is `payload.session_id` if a non-empty string, else `env.KIRO_SESSION_ID`, else `'unknown'`, cut to 200. `cwd` is the payload `cwd` string cut to 1000, else `null`.
- `UserPromptSubmit`: `prompt` must be a string (else `null` record). `promptKind = classifyPrompt(prompt)`; `workflowId = extractWorkflowId(prompt)` (first 4000 chars, `/\bwf_[A-Za-z0-9]{4,40}\b/`); for `user`, `redactForStream(prompt)` gives `prompt` or `null` + `promptRedactionFailed: true`; other kinds store `prompt: null`.
- `PostToolUse`: `toolName` is `payload.tool_name` (string, cut to 200, else `'unknown'`); `test = detectTest(payload.tool_input, payload.tool_response)`, omitted when undefined.
- `PostFileCreate` / `PostFileSave`: `filePath = path.basename(file_path)` (string required, cut to 260).
- `SessionStart`, `Stop`: base fields only.

`detectTest`: the command is `tool_input.command` (or `.cmd`) if a string. Test regex: `/\b(vitest|jest|mocha|ava|pytest|playwright\s+test|cargo\s+test|go\s+test|dotnet\s+test|mvn\s+test|gradlew?\s+test|(npm|pnpm|yarn|bun)(\s+run)?\s+test(:\S+)?|node\s+--test)\b/i`. The response text is `tool_response` if a string, else its `output`, `stdout` or `text` string field. Match `/Exit Code:\s*(-?\d+)\s*$/` on the last 200 chars: `0` is pass, other numbers fail, no match is undefined.

`appendRecord` creates `streamDir` recursively and calls `appendFileSync(file, JSON.stringify(record) + '\n', 'utf8')` with the file name `safeSessionFileName(sessionId) + '.jsonl'`.

## Classifier

`classifyPrompt` trims leading whitespace and tests the first 600 chars. `orchestrator` first: `/^A workflow you launched/i`, `/^A workflow step sent/i`, `/^A workflow step\b/i`, `/^A subagent\b/i`, `/^<workflow_(notification|status|update)>/i`. Then `workflow`: `/^<workflow_prompt>/i`, `/^Task:/`, `/^You are running as a workflow step/i`, `/^You are (a|an|the) [^\n]{0,120}\b(subagent|workflow step)\b/i`, or (anywhere in the first 4000 chars) `<workflow_prompt>`, `You are running as a workflow step`, `This step belongs to workflow`. Everything else is `user`.

## Tool categories and personal messages

`categorizeTool(name)`: lowercase, strip a leading `mcp_<server>_`, then first match in this order: workflow `/(workflow|send_message|subagent|delegate|spawn_agent|invoke_agent)/`; web `/(web|fetch|http|browse|url)/`; shell `/(exec|shell|bash|pwsh|powershell|terminal|command|process)/`; write `/(write|replace|edit|create|append|patch|delete|remove|move|rename|insert)/`; read `/(read|grep|search|find|list|glob|view|cat|open|load|inspect|describe|get)/`; else `other`.

`personalMessageFor({ category, toolName, test, lastFile })`: write `✏️ Writing code` (+ ` · <lastFile>`), read `📖 Reading the codebase`, shell `⌨️ Running a command` (test pass `✅ Tests passed`, fail `🧪 Tests failed`), web `🌐 Browsing the web`, workflow `🧩 Coordinating the crew`, other `⚙️ Using <toolName cut to 40>`. Result cut to 120 code points.

## Installer

`buildHookConfig(recorderPath)` returns `JSON.stringify({ version: 'v1', hooks: [...] }, null, 2) + '\n'`, one entry per trigger in the order SessionStart, UserPromptSubmit, PostToolUse, PostFileCreate, PostFileSave, Stop: `name` `Kiro Live Messenger: <Trigger>`, `description` `Records this event for Kiro Live Messenger. Prints nothing, always exits 0.`, `trigger`, `timeout: 15`, `action: { type: 'command', command: hookCommand(...) }`. `hookCommand` converts backslashes to `/` and returns `node "<path>" <Trigger>`.

- `planInstall(homeDir)` returns `{ hookFile, recorder, streamDir }`.
- `installHook({ homeDir, recorderSource })`: `mkdirSync` (recursive) of `hooksDir`, `appDir`, `streamDir`; write recorder then hook file, each to `<file>.tmp-<pid>` and `renameSync`. Returns `{ ok: true, paths }` or `{ ok: false, reason: 'write_failed', detail: err.code }`. A failure after the recorder write leaves the recorder in place; a retry overwrites it.
- `removeHook({ homeDir })`: `rmSync(file, { force: true })` for hook file and recorder. Returns `{ ok: true, removed: string[], keptStreamDir }` or `{ ok: false, reason: 'remove_failed', detail }`.
- `getInstallStatus({ homeDir, recorderSource })`: `missing` if either file is absent; `current` if the recorder bytes equal and the hook file text equals `buildHookConfig(...)`; else `outdated`. Read errors other than ENOENT count as `outdated`.
- `checkNode(run)` where `run(cmd, args, timeoutMs) => Promise<string | null>`: calls `run('node', ['--version'], 5000)`, parses `/^v(\d+)\./`, returns `{ ok: major >= 20, version }` or `{ ok: false, version: null }`.

Consent and trust checks are the extension's job; the installer only writes when called.

## Stream watcher

```ts
interface StreamWatcherOptions {
  streamDir: string; now: () => number;
  onRecords: (records: StreamRecord[], replay: boolean) => void;
  onError?: (code: string) => void;            // e.g. 'watch_failed', 'read_failed'
  watch?: typeof fs.watch; pollMs?: number;    // default 2000
  replayWindowMs?: number;                     // default 3600000
}
class StreamWatcher { start(): void; notifyChanged(): void; stop(): void }
```

`FileTailer` keeps `{ offset, partial }` per file name. On each scan, for every `*.jsonl`: `statSync`; if `size < offset` reset to 0; if `size > offset` read the delta with `openSync/readSync` (max 1 MB per pass), prepend `partial`, split on `\n`, keep the last piece as the new `partial`, parse each complete line with `parseStreamLine`, skip lines over 64 KB. Deleted files are forgotten.

`start()`: if `streamDir` does not exist, do nothing but start the poll (the folder is created only by install). Initial scan: files with `mtime >= now - replayWindowMs` are read from `max(0, size - 256 KB)` (dropping the first partial line when not starting at 0) and delivered once with `replay = true`; older files get `offset = size`. Then `fs.watch(fs.realpathSync.native(streamDir))`; events are debounced by 50 ms into a scan. `notifyChanged()` schedules the same debounced scan. The poll runs a scan every `pollMs`. A scan in progress sets a `rescan` flag instead of running twice. If `fs.watch` throws or emits `error`, close it, call `onError('watch_failed')`, rely on the poll, and retry the watch on the next poll that finds the folder. `stop()` clears timers and closes the watcher.

`pruneStream(streamDir, now, { maxAgeMs = 7 days, maxFiles = 200 })` deletes `*.jsonl` older than `maxAgeMs`, then the oldest beyond `maxFiles`; ignores per-file errors (another window may prune the same folder); returns `{ deleted }`.

## Crew model

`new CrewModel({ now, selfCwd, selfName })`, `apply(records, replay): CrewUiEvent[]`, `tick(): CrewUiEvent[]` (called every second), `snapshot(): CrewBuddyView[]`, `activity(): CrewActivity`.

Per session: `kind` (`pending`, `window`, `subagent`), `cwdKey` (lowercase, `\` to `/`, no trailing slash, `unknown` for null), `workflowId`, `firstSeenAt`, `lastEventAt`, `running`, `runStartedAt`, `lastToolAt`, `lastTool`, `lastFile`, and the run stats (`toolCounts`, `files` set of max 50, `tests`).

Rules:
- Unknown session id creates a `pending` session. `pending` resolves to `subagent` on a first `workflow` prompt, to `window` on a `user` or `orchestrator` prompt, and to `window` on `tick` 5 s after `firstSeenAt`.
- `UserPromptSubmit`: `running = true`, reset run stats, `runStartedAt = at`. User prompt in a window: `taskStarted`. Orchestrator prompt: `workflowActivity` with label `Workflow update`. Workflow prompt: `workflowActivity` with label `Started a workflow step` on the subagent buddy.
- `PostToolUse`: `lastTool`, `lastToolAt`, `toolCounts[category]++`, `test` counts; `test: 'fail'` emits `nudge`. A tool event on a non-running session sets `running = true` (the extension started mid-run).
- File events: only while running; add basename to `files`, set `lastFile`.
- `Stop`: if running and the run had at least one prompt or tool, emit `summary`; `running = false`.
- `tick`: running sessions with no event for 30 min stop without a summary.
- `signedIn` is emitted when a buddy id first appears, except the self buddy.
- With `replay = true` no events are returned; state still changes.

`buildSnapshot`: window buddy id `window:<cwdKey>`, name `Kiro @ <basename of cwd or 'workspace'>`, merges its sessions (running if any runs, `typing` if any session had a tool within 8 s or a prompt within 3 s, personal message from the most recent session). Subagent buddy id `session:<sessionId>`, name `Crew <workflowId first 10 chars> · <sessionId first 13 chars>` or `Crew <sessionId first 13 chars>`. The self buddy (`window:<selfCwd key>`, name `Kiro @ <selfName>`, `isSelf: true`) always exists. Status: running is `online`; idle under 5 min `online`; under 30 min `away`; else `offline` (self never below `away`). Subagents: `away` for 2 min after Stop, then `offline`; dropped 10 min after the last event. Non-self windows dropped after 2 h idle. Idle personal messages: window `Waiting for your next prompt` or, after a summary, `Done · <n> tools, <m> files`; subagent `Step finished`; running without tools `Thinking…` (window) or `Reading the workflow brief…` (subagent). Sort: self, running, then `lastEventAt` desc; max 50. `avatarSeed` is the buddy id.

## Status machine

`new StatusMachine({ now, finishGraceMs = 3000, mode })` with `setMode(mode)`, `update(activity)`, `tick()`; each returns `{ effective, changed, allFinished }`. A `working` latch becomes true when `activity.anyRunning` is true (and clears any pending finish). When activity goes false while latched, `finishAt = now + finishGraceMs`; when a later `update`/`tick` sees `now >= finishAt` with no running session, the latch clears and the call returns `allFinished: true` once. `effective` is `online`/`busy` from the latch in `auto` mode, else the mode itself. The machine starts unlatched, so a replay that finds running sessions latches without `allFinished`.

## Error handling

| Operation | Failure | Recoverable | Caller receives | Logging |
| --- | --- | --- | --- | --- |
| Recorder (any step) | bad STDIN, timeout, fs error | yes (event lost) | nothing; exit 0 | none (contract) |
| `installHook` | mkdir/write/rename error | yes, retry | `{ ok: false, reason: 'write_failed', detail }` | extension logs warn with `detail` code only |
| `removeHook` | unlink error other than ENOENT | yes | `{ ok: false, reason: 'remove_failed', detail }` | extension logs warn |
| `getInstallStatus` | read error | yes | `outdated` (or `missing` for ENOENT) | none |
| `checkNode` | spawn error, timeout, bad output | yes | `{ ok: false, version: null }` | extension logs info |
| Watcher read | EACCES/EBUSY on a file | yes, next scan | skipped file, `onError('read_failed')` | extension logs warn once per code |
| Watcher watch | `fs.watch` throws | yes, poll fallback | `onError('watch_failed')` | extension logs warn |
| Bad stream line | parse fails | yes | line skipped | none |
| Prune | unlink error | yes | counted as not deleted | none |

## Invariants and ownership

- No stdout from the recorder: owned by the recorder (no console use; the e2e test asserts empty output).
- Nothing written before consent: owned by the extension host (it only calls `installHook` after the button press); crew-core helps by never creating folders outside `installHook`/`appendRecord`.
- Prompt text never leaves the machine: crew-core has no network code; the audit rule keeps net code from importing it.

## Testing

Unit (`test/`): `classify.test.ts`, `tools.test.ts`, `testDetect.test.ts`, `record.test.ts`, `hookConfig.test.ts`, `installer.test.ts` (temp home), `nodeCheck.test.ts` (fake runner), `tail.test.ts`, `watcher.test.ts` (temp dir resolved with `realpathSync.native`, uses `notifyChanged` plus one real `fs.watch` case with a 2 s wait limit), `prune.test.ts` (`utimesSync`), `crewModel.test.ts`, `snapshot.test.ts`, `statusMachine.test.ts`. Integration: `recorder.e2e.test.ts` bundles `src/recorder/main.ts` with esbuild into a temp dir in `beforeAll`, spawns `node` with `HOME`/`USERPROFILE` = temp home, asserts empty stdout/stderr, exit 0, the appended line, and runtime under 1500 ms (the 250 ms target is checked manually with `Measure-Command`).

## Build

`build.mjs`: `typecheck()`, then `bundle({ entryPoints: ['src/recorder/main.ts'], outfile: 'dist/recorder.mjs', platform: 'node', format: 'esm', target: 'node20', minify: false, sourcemap: false, banner: { js: '// Kiro Live Messenger recorder. Prints nothing, always exits 0.' } })`. The extension build copies `packages/crew-core/dist/recorder.mjs`.
