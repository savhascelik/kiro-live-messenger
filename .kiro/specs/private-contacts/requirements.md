# Requirements: private contacts, demo isolation and alerts

## Introduction

The public "Waiting on Kiro Lounge" room is removed for moderation and safety reasons. The global network now offers only mutual contacts with private 1:1 chat and Nudges. Browser visitors of the showcase get their own @handle through a WebCrypto Ed25519 key instead of a guest seat. Demo Mode and live data become mutually exclusive, and incoming messages, requests and Nudges raise alerts in the panel, in the IDE and in a background browser tab. This spec supersedes every Lounge and guest requirement in the `net`, `ui` and `extension-host` specs.

## Requirements

### Contacts only

1. THE product SHALL offer exactly two panel tabs: Crew (local Kiro windows and agents) and Contacts.
2. THE relay SHALL NOT offer any public chat room, chat backlog or broadcast chat message; online users who opt into `"Show me in Online Developers list"` SHALL appear in the live Online Developers directory (up to 40 online non-contact, non-blocked users) so developers can send mutual contact requests.
3. THE relay SHALL deliver a 1:1 message or a Nudge only between mutually accepted contacts; IF the sender is not a mutual contact, THEN THE relay SHALL answer `not_contact` and deliver nothing.
4. IF either side blocked the other, THEN THE relay SHALL drop messages, Nudges and contact requests without telling the sender, and THE blocked user SHALL NOT be able to place a new request.
5. WHEN a contact request repeats a pending request, THE relay SHALL acknowledge it without notifying the target again.
6. WHEN a request was declined, THE relay SHALL silently ignore new requests from the same sender to the same target for 24 hours.
7. THE relay SHALL rate limit contact requests per sender to 5 in a burst, then 1 per 12 minutes.

### Browser identity

8. WHEN a showcase visitor goes live, THE showcase SHALL create an Ed25519 key with `crypto.subtle`, keep it in `localStorage`, and sign the relay challenge with it as `client: 'web'`.
9. THE relay SHALL verify browser and extension signatures the same way, so a browser user owns a real @handle with search, requests, 1:1 chat and Nudge.
10. WHEN the relay answers `handle_taken` or `key_has_other_handle` for a stored browser handle, THE showcase SHALL forget that handle and ask for a new one.

### Message safety

11. THE sanitizer SHALL refuse chat text and personal messages that contain a URL, a `scheme://`, `www.`, a bare domain on a common top-level domain, an IP address, an obfuscated dot, or one of the schemes `javascript:`, `data:`, `vscode:`, `command:`, `file:`, `kiro:`, `mailto:` and similar, with reason `has_link`, on the client and on the relay.
12. THE UI SHALL render message text only as plain text, never as HTML or Markdown.
13. THE relay SHALL keep message text in memory only for delivery and SHALL never write it to disk or logs.

### Demo isolation

14. WHEN the extension activates, THE extension SHALL send `init` only after the real hook install status is known, so an installed hook never shows a demo alert.
15. WHILE Demo Mode is off, THE panel SHALL show no demo buddy, summary, alert or timer; WHEN Demo Mode turns off, all of them SHALL disappear at once.
16. THE Demo Mode SHALL never simulate or touch the network.
17. THE bottom strip SHALL switch Demo and Live in the extension and in the showcase; in the showcase, going live SHALL end the demo and either auto-connect a stored handle or present the single-step `SignInCard`, and turning the demo on SHALL disconnect.
18. IN auto mode, THE extension SHALL use Demo Mode only while the hook is not installed at all, and SHALL detect hook install/removal across open windows without reloading.

### Alerts

19. WHEN a 1:1 message from a contact arrives, a contact request arrives, or an accepted contact comes online, THE panel SHALL show a glossy Luna slide-up alert with a sound, and clicking it SHALL open that contact's chat or request in the Contacts tab.
20. THE Contacts tab SHALL show a badge with unread messages plus pending requests.
21. ACROSS multiple open Kiro windows, ONLY a single leader window SHALL raise IDE alerts or auto-reveal the panel; WHEN a 1:1 message or contact request arrives at the leader window while the panel is hidden and the window is focused, THE extension SHALL reveal the Messenger panel so the Luna slide-up alert and chime play directly inside Kiro; WHEN the leader window is not focused, THE extension SHALL show at most one IDE notification whose "Open Chat" or "View Request" action focuses the panel and opens that contact.
22. WHEN a Nudge from an accepted contact arrives at the leader window while `allowNudges` is on and the panel is hidden, THE extension SHALL reveal the panel and then deliver the Nudge (~220 ms delay) so the shake is visible.
23. WHEN a message, request or Nudge arrives while the showcase tab is hidden, THE showcase SHALL blink the tab title and, if the visitor granted permission, show a browser notification.

## Acceptance criteria

1. `apps/relay/test/hub-safety.test.ts` covers requirements 4 to 7 and server-side link refusal in personal messages.
2. `apps/relay/test/e2e/contacts.test.ts` proves 1:1 chat over the wire, stranger refusal, server-side `too_long`, `looks_like_code`, `has_link`, `rate_limited`, and that no message text reaches the data directory.
3. `packages/protocol/test/sanitize.test.ts` lists link and scheme cases that are refused and prose that is kept.
4. `apps/showcase/test/webIdentity.test.ts` verifies a WebCrypto signature the same way the relay does; `apps/relay/test/auth.test.ts` verifies a WebCrypto signature with the relay code.
5. `packages/ui/test/demo.test.ts` and `alerts.test.ts` prove that turning the demo off restores the real crew, stops all timers and wipes demo alerts.
6. `apps/extension/test/alerts.test.ts` covers requirements 21 and 22.

## Out of scope

- Group chats, message history, read receipts, moderation tooling, account recovery for a lost browser key.
