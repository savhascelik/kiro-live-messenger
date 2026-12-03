# Extension host: design

## Overview

The extension is a set of small services created in `activate` and connected through plain callbacks: `CrewService` (crew-core), `SetupService` (installer), `StatusService` (status machine output, status bar, notifications), `NetService` (net-client) and the `PanelBridge` (webview). Services never import each other's internals; `extension.ts` wires them. Every service takes the `vscode` pieces it needs as constructor arguments, so tests run under Vitest with a small `vscode` mock aliased in `vitest.config.ts`. Stack: TypeScript, `vscode` API 1.100, crew-core, net-client, protocol, esbuild (CJS bundle), Vitest.

## Files (`apps/extension/`)

| Path | Responsibility |
| --- | --- |
| `package.json` | dev manifest (fields below); release derives the shipping manifest from it |
| `build.mjs` | typecheck, bundle, copy inputs |
| `media/activitybar.svg` | monochrome 24x24 ghost outline (`currentColor`) |
| `src/extension.ts` | `activate`/`deactivate`, wiring |
| `src/config.ts` | `readSettings(get)` → typed `Settings`, `SETTING` key constants, `writeMode(mode)` |
| `src/log.ts` | `createLogger(channel)` with `info/warn/error(event, fields)` (codes and counts only) |
| `src/panel/html.ts` | `buildHtml({ cspSource, nonce, scriptUri, styleUri })` (pure) |
| `src/panel/nonce.ts` | `createNonce()` = `crypto.randomBytes(32).toString('base64')` |
| `src/panel/provider.ts` | `MessengerViewProvider implements vscode.WebviewViewProvider` |
| `src/panel/bridge.ts` | `PanelBridge`: queue until `ready`, guard outgoing, snapshot throttle, badge |
| `src/panel/router.ts` | `routeWebviewMessage(msg, handlers)` |
| `src/crew/crewService.ts` | watcher + model + machine + timers |
| `src/setup/setupService.ts` | trust, node check, install/update/remove, setup state |
| `src/setup/nodeRunner.ts` | `execFile`-based runner for `checkNode` |
| `src/status/statusService.ts` | status bar item, mode changes, `allFinished` notification rule |
| `src/net/netService.ts` | gating, `RelayClient` lifecycle, frame mapping |
| `src/net/secretIdentityStore.ts` | `IdentityStore` over `context.secrets` |
| `src/net/consent.ts` | modal consent text and flow |
| `src/demo.ts` | `resolveDemoActive(mode, install)` |
| `src/commands.ts` | command registration |
| `test/vscode-mock.ts` | minimal fakes |

## Manifest (dev `package.json`)

`main: ./dist/extension.cjs`, `engines.vscode: ^1.100.0`, `activationEvents: ["onStartupFinished"]`, `capabilities.untrustedWorkspaces: { supported: "limited", description: "The Kiro hook is only installed in trusted workspaces." }`, `contributes`:

- `viewsContainers.activitybar`: `[{ id: "kiroLiveMessenger", title: "Kiro Live Messenger", icon: "media/activitybar.svg" }]`.
- `views.kiroLiveMessenger`: `[{ type: "webview", id: "kiroLiveMessenger.panel", name: "Messenger" }]`.
- `commands` (category "Kiro Live Messenger"): `kiroLiveMessenger.open`, `.setStatus`, `.installHook`, `.updateHook`, `.removeHook`, `.goOnline`, `.goOffline`, `.toggleDemo`, `.resetIdentity`, `.openWebsite`.
- `configuration` (title "Kiro Live Messenger", every key `"scope": "application"`): `status.mode` enum `auto|online|busy|offline` with enumDescriptions; `network.enabled` boolean false with a markdownDescription listing the data sent; `network.serverUrl` string with `pattern` `^(wss://|ws://(localhost|127\\.0\\.0\\.1)(:\\d+)?/)`; `network.searchable` false; `network.allowNudges` false; `sound.enabled` true; `notifications.kiroFinished` true; `demoMode` enum `auto|on|off`.

`readSettings` re-validates every value (enum membership, URL via net-client `validateServerUrl`) and falls back to the default on an invalid value; an invalid `serverUrl` is surfaced as notice `invalid_server_url`.

## Webview

`resolveWebviewView`: `webview.options = { enableScripts: true, localResourceRoots: [Uri.joinPath(extUri, 'dist', 'webview')] }` (`retainContextWhenHidden` is passed in `registerWebviewViewProvider` options), `webview.html = buildHtml(...)` with `asWebviewUri` for `webview.js` and `webview.css`. `buildHtml` returns a `<!doctype html>` with `<meta charset="utf-8">`, the CSP meta tag (exact string from the webview steering), viewport meta, the stylesheet link, `<div id="root"></div>` and `<script type="module" nonce="${nonce}" src="${scriptUri}"></script>`. Nonces are base64 (characters `A-Za-z0-9+/=`), valid inside the attribute.

`PanelBridge.post(msg)` drops messages failing `isHostToWebview` (logs warn `bridge_drop` with `msg.type`), queues until the webview posted `ready` (queue cap 200, oldest dropped), and coalesces `crew/snapshot` to one post per 250 ms when the JSON differs from the last posted. On `ready` it replays: `init`, `setup`, `status`, latest snapshot, `net/contacts` (cached in `NetService`). `onDidChangeVisibility` resets the badge and the unread count.

`routeWebviewMessage(msg, handlers)` is a `switch` over `msg.type` calling `handlers.setup.install()`, `handlers.status.setMode(mode)`, `handlers.net.sendDm(to, text)`, etc.; it is pure and unit tested.

## Crew wiring (`CrewService`)

On activation: `paths = messengerPaths(os.homedir())`; `pruneStream(paths.streamDir, Date.now())` in a `setTimeout(0)` and try/catch; `model = new CrewModel({ now: Date.now, selfCwd: workspaceFolders[0]?.uri.fsPath ?? null, selfName: workspace.name ?? 'workspace' })`; `machine = new StatusMachine({ now: Date.now, mode })`; `watcher = new StreamWatcher({ streamDir, onRecords, onError })`; a `vscode.workspace.createFileSystemWatcher(new RelativePattern(Uri.file(streamDir), '*.jsonl'))` whose create/change events call `watcher.notifyChanged()`; `setInterval(1000)` calling `model.tick()` and `machine.tick()`. `onRecords(records, replay)` applies them, forwards events (`crew/event`) to the bridge, posts the snapshot, and calls `machine.update(model.activity())`. Machine transitions go to `StatusService`. The service tracks `selfRanThisPeriod` (self buddy `running` seen since the last `allFinished`).

## Setup (`SetupService`)

State: `{ trusted: workspace.isTrusted, nodeVersion, nodeOk, install, paths, working }`, recomputed after every action and on `workspace.onDidGrantWorkspaceTrust`. The recorder bytes come from `workspace.fs.readFile(Uri.joinPath(extUri, 'dist', 'recorder.mjs'))`, read once.

- First activation: if `globalState.get('klm.revealed') !== true` and trusted, run `kiroLiveMessenger.panel.focus` and set the flag. The setup card shown in the panel is the only consent UI; pressing Install is the consent.
- `install()`/`update()`: untrusted → notice `untrusted_workspace`; `checkNode(nodeRunner)` fails → notice `node_missing`; `installHook` failure → notice `install_failed` and log warn `install_failed` with the error code; success → notice `installed`, state refresh, `watcher.notifyChanged()`, Demo Mode re-resolved.
- `remove()`: `removeHook`; success → info message "Removed the Kiro hook and recorder. Your activity history stays in <streamDir>." and notice `removed`; failure → notice `remove_failed`.
- Update offer: on activation, if `install === 'outdated'` and `globalState.get('klm.updateOfferedFor') !== version`, show an info message with "Update" and set the flag.

`nodeRunner(cmd, args, timeoutMs)` uses `child_process.execFile` with `{ timeout, windowsHide: true }` and resolves `stdout` or `null`.

## Status (`StatusService`)

Holds `mode` (from settings) and `effective`; publishes `StatusState` (with `NetService.networkState()`) to the bridge and `NetService`. Status bar item (right, priority 100): `$(pass-filled) Available`, `$(circle-slash) Busy`, `$(eye-closed) Appear Offline`, plus ` $(comment) <n>` when unread > 0; tooltip names the mode; command `kiroLiveMessenger.setStatus`. `setMode` writes the setting with `ConfigurationTarget.Global`; the configuration listener (in every window) calls `machine.setMode`. `allFinished`: always forwards `crew/event allFinished` to the webview; shows the notification only under requirement 16. Known trade-off: two windows may both notify when the focused window is not the one that worked; accepted because no cross-window channel exists without writing extra files.

## Network (`NetService`)

`evaluate()` runs on settings change, identity change and effective status change: `want = settings.network.enabled && identity?.handle && effective !== 'offline'`. Want and no client → create `RelayClient({ url: settings.network.serverUrl, version, identityStore, createSocket: createWsSocket, now: Date.now, random: Math.random, setTimeout, clearTimeout })` and `connect({ handle, status: effective, pm, prefs })`. Not wanted → `disconnect()` and drop the client. Connected and effective changes → `setStatus` on the same connection. Prefs changes → `setPrefs`.

- `claimHandle(raw)`: `normalizeHandle` (null → notice `invalid_handle`), require `network.enabled` (else `network_disabled`), store a pending handle and `evaluate()` with it. On `welcome` the client saves the handle into `SecretStorage`; on a fatal `hello_error` the pending handle is cleared and the notice is forwarded.
- `optIn()`: `consent.ts` shows `showWarningMessage` modal: "Go online with Kiro Live Messenger?" detail: "This connects to <serverUrl>. Only your @handle, your public key, your status (Available or Busy), your personal message and the messages you type are sent. Code, prompts, file names and paths never leave this machine. Directory visibility and Nudges stay off until you turn them on." Button "Go online". Accept → `config.update('network.enabled', true, Global)`; dismiss → notice `consent_declined`.
- Personal message: kept in `globalState` key `klm.personalMessage`, sanitized with `sanitizePersonalMessage` before storing and sending.
- Client events: `state` → update `NetworkState`, publish status; `frame` → `serverFrameToWebview(frame, { selfHandle, searchQuery: client.searchQuery })` to the bridge, cache contacts; `nudge_in`, `contact_request` or a non-own `dm_msg` while the view is hidden → unread++; `net/alerts.ts` raises an IDE notification ("Open Chat" / "View Request" focuses the panel and posts `ui/openContact`) when the panel is hidden or the window unfocused, and reveals the hidden panel before delivering a Nudge when `allowNudges` is on and badge; `notice` → bridge.
- `secretIdentityStore`: `load()` parses `context.secrets.get('kiroLiveMessenger.identity.v1')` with `isStoredIdentity` (invalid → treated as missing, log warn `identity_invalid`); `save()`/`clear()` call `store`/`delete`.
- `resetIdentity()`: modal confirm "Delete your Kiro Live Messenger identity? Your @handle cannot be recovered." → disconnect, clear, publish.

No path, crew record or prompt reaches `NetService`: its constructor receives only settings accessors, the secret store, the bridge and a status getter.

## Build

`build.mjs`: `typecheck()`; check that `../../packages/ui/dist/webview/webview.js`, `webview.css` and `../../packages/crew-core/dist/recorder.mjs` exist (else print `missing build input: <path>` and exit 1); `cleanDir('dist')`; `bundle({ entryPoints: ['src/extension.ts'], outfile: 'dist/extension.cjs', platform: 'node', format: 'cjs', target: 'node20', external: ['vscode', 'bufferutil', 'utf-8-validate'] })`; copy the webview folder to `dist/webview/` and the recorder to `dist/recorder.mjs`.

## Error handling

| Operation | Failure | Recoverable | User sees | Logged |
| --- | --- | --- | --- | --- |
| Prune on activation | fs error | yes | nothing | warn `prune_failed` |
| Watcher | `watch_failed`/`read_failed` | yes (poll) | nothing | warn once per code |
| Recorder bytes read | missing file | fatal for install | notice `install_failed` | error `recorder_missing` |
| Install/remove | see crew-core results | yes | notice and setup card state | warn with error code |
| Node check | not found/old | yes | setup card notice | info `node_check` with ok flag |
| Settings value invalid | bad enum/URL | yes | default used; `invalid_server_url` notice for the URL | warn `setting_invalid` with key |
| Relay connection | see net design | yes | status menu shows connection state, notice | info `net_state` |
| Secret storage | throws | yes | notice `connection_lost` | warn `identity_store_failed` |
| Webview message | invalid | yes | nothing | none (debug only) |
| Any service in `activate` | throws | partial | panel still loads | error `activate_failed` with service name |

## Invariants and ownership

- Zero network by default: `NetService` owns it (no client object exists unless `want` is true); tested with a constructor spy.
- Consent before writes: `SetupService` owns it (installer called only from `install`/`update`, both behind trust and Node checks and a user action).
- CSP and resource roots: owned by `buildHtml` and the provider, tested by exact-string assertions.
- Mode consistency across windows: owned by the application-scoped setting.

## Testing

Unit with the `vscode` mock: `html.test.ts`, `router.test.ts`, `bridge.test.ts` (queue, throttle with fake timers, guard drop), `config.test.ts`, `demo.test.ts`, `setupService.test.ts` (fake installer, trust, node runner), `statusService.test.ts` (notification rule, status bar text), `netService.test.ts` (fake `RelayClient` factory, gating, busy/online status, claim flow), `alerts.test.ts`, `secretIdentityStore.test.ts`. Manual: install the vsix in Kiro, verify panel, demo, hook install, buddy list, opt-in flow against a local relay (`network.serverUrl` = `ws://127.0.0.1:8080/ws`).
