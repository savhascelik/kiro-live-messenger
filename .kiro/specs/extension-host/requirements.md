# Extension host: requirements

## Summary

`apps/extension` is the Kiro IDE / VS Code extension that ties everything together after the crew-core, net and ui tracks are merged: the manifest, activation, the Activity Bar `WebviewViewProvider` with the strict CSP, the typed postMessage bridge, settings (network off by default), commands, the status bar item and notifications, the consented hook setup, and the wiring of crew-core (stream watcher, crew model, status machine) and net-client (relay connection) into the panel. It also bundles the extension, copies the webview bundle and the recorder, and is the only place where `vscode` is imported.

## Functional requirements (EARS)

### Manifest and panel
1. THE extension SHALL contribute an Activity Bar container `kiroLiveMessenger` (title "Kiro Live Messenger", monochrome `media/activitybar.svg`) with one webview view `kiroLiveMessenger.panel` named "Messenger", and SHALL activate on `onStartupFinished`.
2. WHEN the view resolves, THE provider SHALL set `enableScripts: true`, `localResourceRoots` to `dist/webview` only, `retainContextWhenHidden: true`, and HTML with exactly the CSP from `.kiro/steering/webview.md`, a fresh nonce, one module script and one stylesheet.
3. THE provider SHALL validate every message from the webview with `isWebviewToHost` and drop invalid ones, and SHALL validate every outgoing message with `isHostToWebview` before posting.
4. WHEN the webview posts `ready`, THE host SHALL send `init`, `setup`, `status`, the latest `crew/snapshot` and cached network lists.
5. THE host SHALL post `crew/snapshot` at most every 250 ms and only when it changed.

### Settings and commands
6. THE extension SHALL contribute the application-scoped settings `kiroLiveMessenger.status.mode` (`auto`), `kiroLiveMessenger.network.enabled` (`false`), `kiroLiveMessenger.network.serverUrl` (`wss://livemessenger.flownie.com/ws`), `kiroLiveMessenger.network.searchable` (`false`), `kiroLiveMessenger.network.allowNudges` (`false`), `kiroLiveMessenger.sound.enabled` (`true`), `kiroLiveMessenger.notifications.kiroFinished` (`true`) and `kiroLiveMessenger.demoMode` (`auto`).
7. THE extension SHALL contribute the commands Open, Set Status, Install Hook, Update Hook, Remove Hook, Go Online, Go Offline, Toggle Demo Mode, Reset Identity and Open Website, all prefixed `kiroLiveMessenger.`.

### Setup and consent
8. WHEN the extension activates for the first time in a trusted workspace, THE extension SHALL reveal the panel once (globalState flag) and write nothing.
9. WHEN the user presses Install on the setup card or runs Install Hook, THE extension SHALL check workspace trust and `node --version` (major >= 20) and only then call `installHook` with the bundled recorder bytes.
10. IF the workspace is untrusted or Node is missing, THEN THE extension SHALL install nothing and send the notice `untrusted_workspace` or `node_missing`.
11. WHEN the installed recorder or hook file is outdated, THE extension SHALL show the setup card in `outdated` state and offer Update in one notification per extension version.
12. WHEN the user removes the hook, THE extension SHALL delete exactly the hook file and recorder and tell the user which folder kept the activity history.

### Crew and status
13. WHILE running, THE extension SHALL watch the stream folder with both `vscode.workspace.createFileSystemWatcher(new RelativePattern(streamDirUri, '*.jsonl'))` and the crew-core watcher, tick the crew model and status machine every second, and prune the stream folder once on activation.
14. THE extension SHALL resolve Demo Mode as active when `demoMode` is `on`, or `auto` while the install status is not `current`.
15. THE status bar item SHALL show the effective status (Available, Busy, Appear Offline) and unread count, and SHALL open the Set Status quick pick when clicked.
16. WHEN the status machine reports `allFinished` in Auto mode with `notifications.kiroFinished` on, THE extension SHALL show "Kiro finished in every window. Focus shield is back on." with an "Open Messenger" button, if this window is focused or its own workspace ran a prompt in that work period.
17. WHEN the user picks a status in the panel or quick pick, THE extension SHALL write `kiroLiveMessenger.status.mode` to the global settings so every window follows it.

### Network
18. WHILE `network.enabled` is false, THE extension SHALL NOT create a relay client, open a socket or resolve any host.
19. WHEN the webview posts `net/optIn` or Go Online runs, THE extension SHALL show a modal consent naming the server URL and the exact data sent, and SHALL enable the network setting only when the user accepts.
20. THE extension SHALL connect when the network is enabled, a handle is claimed and the effective status is not `offline`, SHALL disconnect otherwise, and SHALL send only the effective status, user-typed personal message, prefs and user actions to the client.
21. WHEN the effective status becomes `online`, THE extension SHALL set status online and join the Lounge; WHEN it becomes `busy`, it SHALL set status busy and leave the Lounge.
22. THE extension SHALL store the Ed25519 identity only in `SecretStorage` under `kiroLiveMessenger.identity.v1`, and Reset Identity SHALL delete it after a modal confirmation.
23. WHEN a DM or Nudge arrives while the view is hidden, THE extension SHALL increase the view badge and status bar unread count and reset them when the view becomes visible.

## Non-functional requirements

- `vscode` is imported only in `apps/extension/src`. Logs use a `LogOutputChannel` and never contain prompts, chat text, personal messages or file paths.
- Activation work under 100 ms before the first await (no synchronous large reads).
- Works in Kiro IDE (VS Code API 1.145) and VS Code 1.100+ (`engines.vscode: ^1.100.0`).

## Acceptance criteria

1. `buildHtml` output contains the exact CSP string with the given `cspSource` and nonce, one `<script type="module" nonce=...>`, and no URL other than the given script and style URIs.
2. Router tests: every `WebviewToHost` variant reaches the right service method; an invalid message reaches nothing.
3. Net gating tests with a fake client: no client is constructed while `network.enabled` is false; enabling plus a handle connects; mode `offline` disconnects; effective `busy` sends status busy and leaves the Lounge.
4. Setup tests with a fake installer: untrusted or missing Node never calls `installHook`; trusted with Node 22 calls it once.
5. Status notification tests: `allFinished` in Auto with the setting on notifies when focused; in Busy mode it does not.
6. `npm run build -w apps/extension` produces `dist/extension.cjs`, `dist/recorder.mjs`, `dist/webview/webview.js`, `dist/webview/webview.css`, and fails with `missing build input` when the ui or crew-core bundle is missing.
7. Manual check in Kiro IDE: panel opens in the Activity Bar, Demo Mode runs without the hook, installing the hook shows the current window as a buddy, and no network traffic happens with default settings.
8. `npm run test -w apps/extension` passes and `npm run verify` passes at the root.

## Out of scope

- Marketplace README, icon PNG, notices and vsix staging (release track), fullscreen mode, localization.
