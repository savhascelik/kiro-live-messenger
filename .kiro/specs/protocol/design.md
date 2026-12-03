# Protocol package: design

## Overview

`packages/protocol/src/` holds types plus small pure functions. Everything that crosses a trust boundary (hook STDIN to stream file, stream file to Extension Host, host to webview, webview to host, client to relay, relay to client) is described here once and validated by a guard that both sides use. Consumers import from `@kiro-live-messenger/protocol` only (the `index.ts` barrel). The package sets `"sideEffects": false` so esbuild tree-shakes unused modules (the recorder bundle pulls only redaction and stream helpers). The guards are hand-written (no schema library) to keep zero dependencies and keep bundles small.

## Files

| File | Content |
| --- | --- |
| `index.ts` | re-exports everything below |
| `limits.ts` | constants |
| `stream.ts` | stream record types, `parseStreamLine`, `safeSessionFileName` |
| `crew.ts` | crew view models and events |
| `status.ts` | status modes, network state |
| `relay.ts` | relay frame types, `UserPresence`, `ChatMsg`, error codes, `authMessage()` |
| `webview.ts` | `HostToWebview`, `WebviewToHost`, `SetupState`, `UiSettings`, `NoticeCode` |
| `guards/kit.ts` | `isObject`, `isStr(v, min, max)`, `isInt(v, min, max)`, `isBool`, `isOneOf(v, list)`, `isArrayOf(v, guard, max)`, `isHandle`, `isMsgId` |
| `guards/shared.ts` | guards for `UserPresence`, `ChatMsg`, `CrewBuddyView`, `SummaryCard`, `CrewUiEvent`, `StatusState`, `SetupState`, `UiSettings` |
| `guards/hostToWebview.ts` | `isHostToWebview` |
| `guards/webviewToHost.ts` | `isWebviewToHost` |
| `guards/clientFrame.ts` | `parseClientFrame` |
| `guards/serverFrame.ts` | `parseServerFrame` |
| `sanitize.ts` | `sanitizeChatText`, `sanitizePersonalMessage`, `normalizeHandle`, `isReservedHandle`, `codePointLength`, `looksLikeCode` |
| `redact.ts` | `redactSecrets`, `redactPaths`, `redactForStream` |
| `rate.ts` | `TokenBucket`, `CooldownMap` |
| `mapping.ts` | `serverFrameToWebview(frame, ctx)`: shared relay-to-UI mapping used by the extension host and the showcase |

Guards switch on the discriminant, then check each field; any extra field is ignored by the type but never copied (consumers use the narrowed object as is; the relay rebuilds outgoing frames from its own state, never by spreading input).

## limits.ts

```ts
export const PROTOCOL_VERSION = 1;
export const STREAM_VERSION = 1;
export const RELAY_URL = 'wss://livemessenger.flownie.com/ws';
export const AUTH_CONTEXT = 'klm-auth-v1';
export const LOBBY_ROOM_ID = 'waiting-on-kiro';
export const LOBBY_ROOM_NAME = 'Waiting on Kiro Lounge';
export const MAX_CHAT_CHARS = 280;              // code points, after sanitizing
export const MAX_CHAT_LINES = 6;
export const MAX_RAW_TEXT_CHARS = 1120;         // guard cap before sanitizing (4 x 280 UTF-16 units)
export const MAX_PERSONAL_MESSAGE_CHARS = 80;
export const MAX_STREAM_PROMPT_CHARS = 500;
export const MAX_FRAME_BYTES = 4096;               // client to relay
export const MAX_SERVER_FRAME_BYTES = 262144;      // relay to client
export const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;
export const RESERVED_HANDLES = ['admin','administrator','kiro','system','support','root','mod','moderator','flownie','relay','server','official','staff','null','undefined'];
export const GUEST_PREFIX = 'guest';            // claimed handles may not start with it; guests are guest_xxxx
export const CHAT_RATE = { capacity: 5, refillMs: 2000 };
export const FRAME_RATE = { capacity: 20, refillMs: 500 };
export const SEARCH_RATE = { capacity: 5, refillMs: 6000 };
export const CONNECT_RATE = { capacity: 10, refillMs: 6000 };   // new connections per IP
export const CONTACT_REQUEST_RATE = { capacity: 10, refillMs: 360000 };
export const NUDGE_COOLDOWN_MS = 30000;          // per sender and target
export const NUDGE_RECEIVE_MIN_GAP_MS = 10000;   // client side: max one shake per 10 s
export const HELLO_TIMEOUT_MS = 10000;
export const HEARTBEAT_MS = 25000;
export const IDLE_TIMEOUT_MS = 70000;
export const MAX_CONNECTIONS_PER_IP = 8;
export const MAX_CONNECTIONS_PER_IDENTITY = 4;
export const MAX_CONTACTS = 200;
export const MAX_LOBBY_MEMBERS = 500;
export const LOBBY_BACKLOG = 30;
export const MAX_SEARCH_RESULTS = 20;
export const MAX_BAD_FRAMES = 3;
```

## stream.ts

```ts
export type HookTrigger = 'SessionStart'|'UserPromptSubmit'|'PostToolUse'|'PostFileCreate'|'PostFileSave'|'Stop';
export const HOOK_TRIGGERS: readonly HookTrigger[];
export type PromptKind = 'user' | 'workflow' | 'orchestrator';
interface RecordBase { v: 1; at: number; trigger: HookTrigger; sessionId: string; cwd: string | null }
export interface SessionStartRecord extends RecordBase { trigger: 'SessionStart' }
export interface PromptRecord extends RecordBase {
  trigger: 'UserPromptSubmit'; promptKind: PromptKind;
  prompt: string | null;              // redacted, <= 500 code points, only for promptKind 'user'
  promptRedactionFailed?: true; workflowId?: string;   // /^wf_[A-Za-z0-9]{4,40}$/
}
export interface ToolRecord extends RecordBase { trigger: 'PostToolUse'; toolName: string; test?: 'pass' | 'fail' }
export interface FileRecord extends RecordBase { trigger: 'PostFileCreate' | 'PostFileSave'; filePath: string } // basename only
export interface StopRecord extends RecordBase { trigger: 'Stop' }
export type StreamRecord = SessionStartRecord | PromptRecord | ToolRecord | FileRecord | StopRecord;
export function parseStreamLine(line: string): StreamRecord | null;
export function safeSessionFileName(sessionId: string): string;
```

`parseStreamLine` limits: `sessionId` 1..200 chars, `cwd` string up to 1000 chars or `null`, `at` a finite number > 0, `toolName` 1..200, `filePath` 1..260, `prompt` up to 2000 or `null`. A `UserPromptSubmit` without `promptKind` parses as `'user'` (forward/backward compatible). `safeSessionFileName` replaces every char outside `[A-Za-z0-9_-]` with `_`, cuts to 80, and returns `unknown` for an empty result.

## crew.ts

```ts
export type ToolCategory = 'write' | 'read' | 'shell' | 'web' | 'workflow' | 'other';
export const TOOL_CATEGORIES: readonly ToolCategory[];
export type BuddyStatus = 'online' | 'busy' | 'away' | 'offline';
export type BuddyKind = 'window' | 'subagent';
export interface CrewBuddyView {
  id: string;                 // 'window:<lowercased cwd>' or 'session:<sessionId>', <= 300 chars
  kind: BuddyKind; displayName: string;   // <= 80
  status: BuddyStatus; personalMessage: string;  // <= 120
  typing: boolean; running: boolean; isSelf: boolean;
  workflowId: string | null; avatarSeed: string; lastEventAt: number;
}
export interface SummaryCard {
  buddyId: string; displayName: string; startedAt: number; endedAt: number;
  toolCounts: Record<ToolCategory, number>; toolTotal: number;
  files: string[];            // basenames, <= 8 entries
  moreFiles: number; tests: { pass: number; fail: number };
}
export interface CrewActivity { anyRunning: boolean; runningCount: number }
export type CrewUiEvent =
  | { kind: 'signedIn'; buddyId: string; displayName: string }
  | { kind: 'taskStarted'; buddyId: string; displayName: string }
  | { kind: 'workflowActivity'; buddyId: string; displayName: string; label: string }   // label <= 80
  | { kind: 'nudge'; buddyId: string; displayName: string; reason: 'testFailed' }
  | { kind: 'summary'; summary: SummaryCard }
  | { kind: 'allFinished'; at: number };
```

## status.ts

```ts
export type StatusMode = 'auto' | 'online' | 'busy' | 'offline';
export type EffectiveStatus = 'online' | 'busy' | 'offline';
export type PresenceStatus = 'online' | 'busy';
export type ConnectionState = 'disabled' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export interface NetworkState {
  enabled: boolean; connection: ConnectionState; handle: string | null; guest: boolean;
  searchable: boolean; allowNudges: boolean; personalMessage: string; lastError: NoticeCode | null;
}
export interface StatusState { mode: StatusMode; effective: EffectiveStatus; anyRunning: boolean; network: NetworkState }
```

## relay.ts

```ts
export interface UserPresence { handle: string; status: 'online' | 'busy' | 'offline'; pm: string; guest: boolean; allowNudges: boolean }
export interface ChatMsg { id: string; from: string; to: string | null; text: string; at: number } // to null = lobby
export type HelloErrorCode = 'bad_version' | 'bad_signature' | 'handle_invalid' | 'handle_reserved' | 'handle_taken'
  | 'key_has_other_handle' | 'too_many_connections' | 'hello_timeout';
export type RelayErrorCode = 'bad_request' | 'rate_limited' | 'cooldown' | 'empty' | 'too_long' | 'looks_like_code'
  | 'not_found' | 'offline' | 'busy' | 'nudges_disabled' | 'not_contact' | 'not_in_lobby' | 'guest_forbidden' | 'contact_limit';
export type ClientFrame =
  | { t: 'hello'; v: 1; client: 'extension' | 'web'; auth: { kind: 'key'; handle: string; publicKey: string; signature: string } | { kind: 'guest' };
      status: PresenceStatus; pm: string; prefs: { searchable: boolean; allowNudges: boolean } }
  | { t: 'status'; status: PresenceStatus; pm: string }
  | { t: 'prefs'; searchable: boolean; allowNudges: boolean }
  | { t: 'lobby_join' } | { t: 'lobby_leave' } | { t: 'ping' }
  | { t: 'lobby_say'; id: string; text: string }
  | { t: 'dm'; id: string; to: string; text: string }
  | { t: 'nudge'; id: string; to: string }
  | { t: 'search'; id: string; query: string }               // 2..20 chars of [a-z0-9_]
  | { t: 'contact_add'; id: string; handle: string }
  | { t: 'contact_respond'; handle: string; accept: boolean }
  | { t: 'contact_remove'; handle: string } | { t: 'block'; handle: string } | { t: 'unblock'; handle: string };
export type ServerFrame =
  | { t: 'challenge'; v: 1; nonce: string }                   // base64url of 32 random bytes
  | { t: 'welcome'; handle: string; guest: boolean; serverTime: number; contacts: UserPresence[]; requestsIn: string[]; blocked: string[] }
  | { t: 'hello_error'; code: HelloErrorCode }
  | { t: 'presence'; user: UserPresence }
  | { t: 'contacts'; contacts: UserPresence[]; requestsIn: string[]; blocked: string[] }
  | { t: 'contact_request'; from: string }
  | { t: 'lobby_state'; members: UserPresence[]; backlog: ChatMsg[] }
  | { t: 'lobby_member'; user: UserPresence; joined: boolean }
  | { t: 'lobby_msg'; msg: ChatMsg } | { t: 'dm_msg'; msg: ChatMsg }
  | { t: 'nudge_in'; from: string; via: 'lobby' | 'contact' }
  | { t: 'search_results'; id: string; results: UserPresence[] }
  | { t: 'ack'; id: string }
  | { t: 'error'; id: string | null; code: RelayErrorCode; retryAfterMs: number | null }
  | { t: 'pong' };
export function authMessage(nonce: string, handle: string): string; // `${AUTH_CONTEXT}:${nonce}:${handle}`
```

Field rules used by both parsers: `id` matches `^[A-Za-z0-9_-]{1,32}$`; handles match `HANDLE_PATTERN`; `publicKey` is base64url of length 43 (32 bytes); `signature` base64url length 86 (64 bytes); `nonce` base64url length 43; `text` 1..`MAX_RAW_TEXT_CHARS`; `pm` 0..`MAX_PERSONAL_MESSAGE_CHARS * 2`; arrays capped (`contacts` 200, `members` 500, `backlog` 30, `results` 20, `requestsIn` and `blocked` 200). Frame byte size is measured with `new TextEncoder().encode(raw).length`; `parseClientFrame` rejects above `MAX_FRAME_BYTES`, `parseServerFrame` above `MAX_SERVER_FRAME_BYTES`.

## webview.ts

```ts
export type InstallStatus = 'missing' | 'current' | 'outdated';
export interface SetupState {
  trusted: boolean; nodeVersion: string | null; nodeOk: boolean | null; install: InstallStatus;
  paths: { hookFile: string; recorder: string; streamDir: string };   // local display only
  working: boolean;
}
export interface UiSettings { sound: boolean; notifyKiroFinished: boolean; demoMode: 'auto' | 'on' | 'off' }
export type NoticeCode = RelayErrorCode | HelloErrorCode | 'network_disabled' | 'consent_declined' | 'connection_lost'
  | 'invalid_handle' | 'invalid_server_url' | 'install_failed' | 'remove_failed' | 'node_missing' | 'untrusted_workspace' | 'installed' | 'removed' | 'delivered';
export type HostToWebview =
  | { type: 'init'; version: string; selfName: string; settings: UiSettings; demoActive: boolean }
  | { type: 'setup'; setup: SetupState }
  | { type: 'settings'; settings: UiSettings; demoActive: boolean }
  | { type: 'crew/snapshot'; buddies: CrewBuddyView[]; activity: CrewActivity }   // buddies <= 50
  | { type: 'crew/event'; event: CrewUiEvent }
  | { type: 'status'; status: StatusState }
  | { type: 'net/contacts'; contacts: UserPresence[]; requestsIn: string[]; blocked: string[] }
  | { type: 'net/presence'; user: UserPresence }
  | { type: 'net/lobby'; members: UserPresence[]; backlog: ChatMsg[] }
  | { type: 'net/lobbyMember'; user: UserPresence; joined: boolean }
  | { type: 'net/message'; channel: 'lobby' | 'dm'; msg: ChatMsg; own: boolean }
  | { type: 'net/nudge'; from: string }
  | { type: 'net/contactRequest'; from: string }
  | { type: 'net/searchResults'; query: string; results: UserPresence[] }
  | { type: 'net/notice'; level: 'info' | 'error'; code: NoticeCode; retryAfterMs: number | null };
export type WebviewToHost =
  | { type: 'ready' } | { type: 'net/optIn' } | { type: 'net/lobbyJoin' } | { type: 'net/lobbyLeave' }
  | { type: 'setup/install' } | { type: 'setup/remove' } | { type: 'setup/update' } | { type: 'openSettings' }
  | { type: 'status/setMode'; mode: StatusMode }
  | { type: 'net/claimHandle'; handle: string }              // <= 32 chars, host normalizes
  | { type: 'net/setPrefs'; searchable: boolean; allowNudges: boolean }
  | { type: 'net/setPersonalMessage'; text: string }         // <= 160
  | { type: 'net/sendLobby'; text: string } | { type: 'net/sendDm'; to: string; text: string }  // text <= MAX_RAW_TEXT_CHARS
  | { type: 'net/nudge'; to: string } | { type: 'net/search'; query: string }
  | { type: 'net/contactAdd'; handle: string } | { type: 'net/contactRespond'; handle: string; accept: boolean }
  | { type: 'net/contactRemove'; handle: string } | { type: 'net/block'; handle: string } | { type: 'net/unblock'; handle: string }
  | { type: 'settings/set'; key: 'sound' | 'notifyKiroFinished'; value: boolean }
  | { type: 'settings/setDemo'; value: 'auto' | 'on' | 'off' }
  | { type: 'openExternal'; target: 'homepage' | 'repository' };
```

The showcase reuses `HostToWebview`/`WebviewToHost` unchanged; its simulated host answers the same messages.

## sanitize.ts

`sanitizeChatText(input): { ok: true; text } | { ok: false; reason: 'empty' | 'too_long' | 'looks_like_code' }`, in this order:

1. `input.normalize('NFC')`, `\r\n?` to `\n`, tab to space.
2. Remove `[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]`.
3. Collapse `\n{3,}` to `\n\n`, trim each line end, trim the whole text. Empty gives `empty`.
4. `looksLikeCode(text)` gives `looks_like_code`. It is true when the text contains three backticks, or has at least 3 lines and at least half of them end in `;`, `{` or `}` or start with `import`, `export`, `const`, `let`, `var`, `function`, `def`, `class`, `#include`, `using`, `package`, `public`, `private`, or is a single line matching `^\s*(import\s.+\sfrom\s|#include\s|using\s+[A-Z][\w.]*;)`.
5. `redactPaths(redactSecrets(text))`.
6. More than `MAX_CHAT_LINES` lines or more than `MAX_CHAT_CHARS` code points gives `too_long`.

`sanitizePersonalMessage` does the same with newlines replaced by spaces, then 80 code points; empty is allowed there (`{ ok: true, text: '' }`). `normalizeHandle` follows requirement 7; `isReservedHandle(h)` is true for `RESERVED_HANDLES` and anything starting with `guest`. `codePointLength(s)` is `[...s].length`.

## redact.ts

`redactSecrets` replaces with `[redacted]`: `AKIA[0-9A-Z]{16}`; `gh[pousr]_[A-Za-z0-9]{36,}`; `github_pat_[A-Za-z0-9_]{20,}`; `sk-[A-Za-z0-9_-]{20,}`; `xox[abprs]-[A-Za-z0-9-]{10,}`; `AIza[0-9A-Za-z_-]{35}`; JWT `eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}`; PEM private key blocks; `(password|passwd|pwd|secret|token|api[_-]?key)\s*[:=]\s*\S+` (case-insensitive, keeps the key name); hex runs of 40+ and base64 runs of 48+ characters.

`redactPaths` replaces with `[path]`: Windows drive paths `\b[A-Za-z]:[\\/][^\s"'<>|]*`; UNC `\\\\[^\s\\]+\\[^\s"'<>|]*`; `file://\S+`; POSIX absolute paths with at least two segments preceded by start, whitespace, `(`, `"` or `'`; `~/\S+`. URLs such as `https://a.b/c/d` are not paths (the `//` follows `:`).

`redactForStream(text): { text: string | null; failed: boolean }` runs `redactSecrets` in try/catch, cuts to 500 code points with a trailing `…`, and returns `{ text: null, failed: true }` on any exception.

## rate.ts

`new TokenBucket({ capacity, refillMs }, now)` starts full and refills one token per `refillMs` (fractional refill based on elapsed time); `take()` returns `{ ok: true }` or `{ ok: false, retryAfterMs }` (time until the next whole token, rounded up). `new CooldownMap(ms, now, maxEntries = 10000)`; `hit(key)` returns `{ ok: true }` and records the time, or `{ ok: false, retryAfterMs }`; when full it deletes expired entries, then the oldest.

## mapping.ts

`serverFrameToWebview(frame: ServerFrame, ctx: { selfHandle: string | null; searchQuery(id: string): string }): HostToWebview[]`:

| Server frame | HostToWebview output |
| --- | --- |
| `welcome`, `contacts` | `net/contacts` |
| `presence` | `net/presence` |
| `contact_request` | `net/contactRequest` |
| `lobby_state` | `net/lobby` |
| `lobby_member` | `net/lobbyMember` |
| `lobby_msg` / `dm_msg` | `net/message` with `channel` `lobby` / `dm` and `own = msg.from === ctx.selfHandle` |
| `nudge_in` | `net/nudge` |
| `search_results` | `net/searchResults` with `query = ctx.searchQuery(id)` |
| `error` | `net/notice` with `level: 'error'`, `code`, `retryAfterMs` |
| `challenge`, `hello_error`, `ack`, `pong` | `[]` (handled by the client state machine) |

## Error handling and invariants

All functions are total: guards and parsers return `false`/`null`, sanitizers return result objects, redaction returns the input unchanged if a regex throws (except `redactForStream`, which reports failure). Nothing logs. Enforcement ownership: the protocol package owns the *definition* of every limit and validation rule; the relay owns enforcement as the authority; the clients call the same functions for early feedback.

## Testing

Pure unit tests in `packages/protocol/test/`: `stream.test.ts`, `guards-webview.test.ts`, `guards-relay.test.ts`, `sanitize.test.ts`, `redact.test.ts`, `rate.test.ts`, `purity.test.ts` (reads `src/**` and fails on `from 'node:`, `from 'vscode'`, `document.`, `window.`). Use table-driven cases to keep files short.
