# Protocol package: requirements

## Summary

`@kiro-live-messenger/protocol` is the single source of truth shared by every other package: stream JSONL record types and parser, crew view models, status types, the webview/extension `postMessage` unions with type guards for both directions, relay wire frames with parsers, limit constants, the chat sanitizer, secret and path redaction, and rate-limit primitives. It is pure TypeScript with no Node or DOM imports so it runs in the recorder, Extension Host, relay, webview and browser showcase. The scaffold step builds it first; it is frozen while the parallel tracks run.

## Functional requirements (EARS)

1. THE protocol package SHALL export the limit constants `MAX_CHAT_CHARS = 280`, `MAX_PERSONAL_MESSAGE_CHARS = 80`, `NUDGE_COOLDOWN_MS = 30000`, `CHAT_RATE = { capacity: 5, refillMs: 2000 }` and the other constants listed in the design.
2. THE protocol package SHALL export the `StreamRecord` union and `parseStreamLine(line)`, which SHALL return a typed record for a valid line and `null` for any line that is not valid JSON, has `v !== 1`, has an unknown trigger or misses a required field; unknown extra fields SHALL be ignored.
3. THE protocol package SHALL export `HostToWebview` and `WebviewToHost` unions and the guards `isHostToWebview(value)` and `isWebviewToHost(value)`, which SHALL return `true` only for objects whose `type` and every field match the union, including string length caps and enum values.
4. THE protocol package SHALL export `ClientFrame` and `ServerFrame` unions and `parseClientFrame(raw)` / `parseServerFrame(raw)`, which SHALL return `null` for invalid JSON, any field that does not match, client frames larger than 4096 UTF-8 bytes, and server frames larger than 256 KB.
5. WHEN `sanitizeChatText(text)` is called, THE sanitizer SHALL normalize to NFC, remove control and bidirectional override characters, collapse blank-line runs, trim, reject empty text, reject text that looks like code, redact secrets and absolute paths, and reject text longer than 280 code points.
6. WHEN `sanitizePersonalMessage(text)` is called, THE sanitizer SHALL apply the same rules on a single line with a limit of 80 code points.
7. WHEN `normalizeHandle(input)` is called, THE function SHALL strip one leading `@`, lowercase and trim the input, and return it only if it matches `^[a-z0-9_]{3,20}$` and is not reserved; otherwise it SHALL return `null`.
8. THE protocol package SHALL export `redactSecrets`, `redactPaths` and `redactForStream`, where `redactForStream` SHALL cap output at 500 code points and report failure instead of throwing.
9. THE protocol package SHALL export `TokenBucket` and `CooldownMap` that take an injected clock and report `retryAfterMs` when a request is refused.
10. THE protocol package SHALL export `safeSessionFileName(sessionId)` that maps any session id to `[A-Za-z0-9_-]{1,80}`.
11. THE protocol package SHALL export `serverFrameToWebview(frame, ctx)` that maps relay frames to `HostToWebview` messages for both the extension host and the showcase.

## Non-functional requirements

- No runtime dependencies; no `node:*`, `vscode` or DOM imports (checked by a unit test that scans `src/`).
- Every file under 250 lines.
- Guards never throw, for any input including `null`, arrays, prototype-polluting keys and huge strings.

## Acceptance criteria

1. `npm run test -w packages/protocol` passes with tests for every exported function.
2. Each `HostToWebview` and `WebviewToHost` variant has one accepted sample and at least one rejected sample (wrong enum, overlong string, missing field).
3. `parseClientFrame` returns `null` for a 4097-byte frame and for `{"t":"dm","id":"1","to":"Bob!","text":"hi"}`.
4. `sanitizeChatText` returns `{ ok: false, reason: 'too_long' }` for 281 emoji and `{ ok: true }` for 280 emoji.
5. `sanitizeChatText('see C:\\Users\\me\\secret.ts')` yields text containing `[path]` and not `Users`.
6. `sanitizeChatText('```js\nconst a = 1;\n```')` returns reason `looks_like_code`.
7. `redactSecrets('key sk-abcdefghijklmnopqrstuvwx')` contains `[redacted]`.
8. A `TokenBucket({ capacity: 5, refillMs: 2000 })` allows 5 takes at t=0, refuses the sixth with `retryAfterMs` 2000, and allows one more at t=2000.
9. `npm run typecheck -w packages/protocol` passes.

## Out of scope

- Transport code, persistence, UI rendering, cryptography (signing lives in net-client and relay).
