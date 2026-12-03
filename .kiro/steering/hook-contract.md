---
inclusion: always
---

# Kiro hook contract

Applies to the product recorder (`packages/crew-core/src/recorder/`) and to this repository's own project hooks (`.kiro/hooks/*.json`, `scripts/hooks/*.mjs`).

## Format

Hook files are v1 JSON: `{ "version": "v1", "hooks": [ { "name", "description", "trigger", "timeout": 15, "action": { "type": "command", "command": "node \"C:/abs/path/script.mjs\" <Trigger>" } } ] }`. Triggers used: `SessionStart`, `UserPromptSubmit`, `PostToolUse`, `PostFileCreate`, `PostFileSave`, `Stop`. Never hook `PreToolUse`. The command gets one JSON object on STDIN:

| Trigger | STDIN keys |
| --- | --- |
| `SessionStart` | `session_id`, `hook_event_name`, `cwd` |
| `UserPromptSubmit` | + `prompt` |
| `PostToolUse` | + `tool_name`, `tool_input`, `tool_response` (shell output ends with `Exit Code: N`) |
| `PostFileCreate`, `PostFileSave` | + `file_path` (absolute) |
| `Stop` | `session_id`, `hook_event_name`, `cwd` |

## Non-negotiable behaviour

1. Print nothing to stdout or stderr. Any stdout is added to the agent's context.
2. Always exit 0: `main().catch(() => {}).finally(() => process.exit(0))`; every helper returns `null` instead of throwing.
3. Read STDIN with a 3 s timeout.
4. Finish in under 250 ms: no network, no git, no large imports, one bundled `.mjs` file. Heavy work is spawned detached (`stdio: 'ignore'`, `windowsHide: true`, `.unref()`) and reports to a file.
5. The recorder appends exactly one JSON line per event with `appendFileSync` to `stream/<safe session id>.jsonl` and returns immediately when `KIRO_LIVE_MESSENGER_RECORDER_OFF=1`.
6. Redact before writing; never store `tool_input` or `tool_response`.

## Install rules (product)

- One consent card lists every absolute path before anything is written. Trusted workspaces only. `node --version` must report major 20 or newer, otherwise install nothing.
- Remove deletes exactly the hook file and the recorder, and tells the user the stream folder it kept.
- On activation compare the bundled recorder bytes with the installed copy and offer "Update" once per extension version.
- Prune the stream folder only from the extension (files older than 7 days, keep the newest 200), never from the hook.
