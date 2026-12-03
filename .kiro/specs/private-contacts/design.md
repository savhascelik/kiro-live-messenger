# Design: private contacts, demo isolation and alerts

## Protocol (`packages/protocol`)

- Removed frames: `lobby_join`, `lobby_leave`, `lobby_say`, `lobby_state`, `lobby_member`, `lobby_msg`; removed `HelloAuth` guest kind, `UserPresence.guest`, `NetworkState.guest`, `welcome.guest` and `nudge_in.via`. `ChatMsg.to` is always a handle.
- Removed webview messages: `net/lobby`, `net/lobbyMember`, `net/lobbyJoin`, `net/lobbyLeave`, `net/sendLobby`; `net/message` has no `channel`. Added `ui/openContact { handle, view: 'chat' | 'request' }`, `ui/panelShown`, `net/directory { users }` (host to webview, mapped from relay `{ t: 'directory', users }` capped at 40), and `net/signIn { handle, searchable, allowNudges }` (webview to host).
- `links.ts` `containsLink(text)` folds look-alikes with NFKC, lowercases, maps odd dots and slashes, then tests scheme, `www.`, IPv4, host-with-path, bare-domain (common TLD list) and obfuscated-dot patterns. `sanitizeChatText` and `sanitizePersonalMessage` call it before the code check and fail with `has_link`, which is also a `RelayErrorCode`.
- Limits: `CONTACT_REQUEST_RATE` 5 burst then 1 per 12 min; `CONTACT_REQUEST_RESEND_MS` 24 h. `CooldownMap.active(key)` checks without recording.

## Relay (`apps/relay`)

`hub/lobby.ts` is deleted; `newMessageId` moved to `hub/direct.ts`. `HubContext` has no backlog and gains `declined: CooldownMap`. `OnlineUser` has no `guest` or `lobbyConns`. Presence goes to online mutual contacts only, while `hub/directory.ts` builds `directoryFor(ctx, viewer)` (up to 40 online searchable users excluding self, accepted contacts and blocked handles) sent on welcome, contact/block changes, and broadcast on connect, disconnect, status/pm or prefs updates. `direct.ts`: self, unknown, blocked (silent ack), not mutual, rate, sanitize, offline. `nudge.ts`: mutual contacts only. `contacts.ts`: silent acks for blocked, already-pending and recently declined requests; `contact_request` is sent once per pending request; a decline records `sender>target` in `declined`. Messages are relayed and forgotten; `FileStore` holds only user records.

## Extension (`apps/extension`)

- `extension.ts` no longer posts `init` with a fixed `missing` install status. `postSettings()` sends `init` on its first call, which happens from `SetupService.refresh()` once the recorder bytes and install status are known (or from the `setup.init()` failure path); later calls send `settings`. `SetupService` also polls disk every 3 s so hook install/remove in one window updates other windows immediately.
- `demo.ts`: auto mode is active only for `missing`.
- Multi-window sync: `context.secrets.onDidChange` triggers `NetService.reloadIdentity()`, `kiroLiveMessenger.status.personalMessage` is stored as an application-scoped global setting synced via `onDidChangeConfiguration`, and `provider.onVisible` posts `ui/panelShown` to replay the 3D TwinOrbit greeting.
- `net/windowLeader.ts` coordinates `<homeDir>/.kiro/kiro-live-messenger/active-window.json` so non-leader windows stay silent. `net/alerts.ts` `NetAlerts.onFrame(frame, self, msgs)`: on the leader window when `!panelVisible()` and `windowFocused()`, `dm_msg`, `contact_request` and `nudge_in` (with `allowNudges`) auto-reveal `kiroLiveMessenger.panel` and deliver `msgs` after 220 ms so the glossy Luna slide-up alert card / chime / shake plays directly inside Kiro; when `!windowFocused()`, `dm_msg` and `contact_request` raise at most one `showInformationMessage(text, action)` whose action focuses the panel and posts `ui/openContact`, and `nudge_in` reveals the panel.

## UI (`packages/ui`)

- Tabs `crew | contacts`; `SignInCard` unifies network opt-in, `@handle` claim and privacy checkboxes into one step (`net/signIn`), and `OnlineDirectory` lists `state.net.directory` below accepted contacts with instant `+ Add` -> `Requested` feedback. `view.highlight` marks a request opened from an alert. `LoungeView`, `demo/lounge.ts` and lobby state are deleted.
- `state/toasts.ts` `systemToast` adds `message`, `request` and contact `online` alerts with `open` targets; `Toasts.tsx` makes those cards clickable (`openContact`). `effects.ts` plays the message tune for messages and requests and the sign-in tune for a contact coming online.
- `selectors.totalUnread` = unread DMs + pending requests (Contacts badge).
- `withDemo` only swaps crew data: while active it holds back host crew and plays the script; on deactivate it stops the engine and emits the latest real snapshot (or an empty one). Script output after stop is dropped. `reduceHost` wipes crew, summaries, alerts and the finished banner when `demoActive` goes from true to false.
- `StatusStrip` switches Demo and Live on both surfaces.

## Showcase (`apps/showcase`)

- `lobby/webIdentity.ts`: `crypto.subtle` Ed25519 key, raw public key and PKCS#8 private key as base64url in `localStorage` (`klm.web.identity`), plus the confirmed handle.
- `lobby/relayClient.ts`: same-origin socket loop, key-signed hello, client-side limits mirroring the relay, backoff 2 s to 30 s, fatal hello errors stop retries.
- `lobby/lobbyClient.ts`: the only `new WebSocket` (audit rule `showcase-remote-allowlist`).
- `host/showcaseHost.ts`: Demo (default) keeps the network off; `net/optIn` or the Live switch ends the demo; with a stored handle it connects at once, else the UI shows the handle claim. Contacts, DMs, Nudges, search and blocks go to the relay client.
- `host/attention.ts`: while `document.hidden`, blinks the title every second and shows a `Notification` when permission is granted; permission is requested from the opt-in click.
