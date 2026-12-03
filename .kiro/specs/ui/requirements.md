# UI (webview + web showcase): requirements

## Summary

The ui track builds the messenger interface once and ships it twice. `packages/ui` is a React 19 app (`MessengerApp`) with our own procedural Luna/Aero SVG art, Web Audio synthesized sounds, the Kiro Crew buddy list, personal messages, "typing...", Nudge shake, Stop summary cards, the Waiting on Kiro Lounge chat, contacts, the top status menu, setup and opt-in cards, and a rich Demo Mode. It talks to its host only through a `HostPort` carrying the protocol's `HostToWebview`/`WebviewToHost` messages, and its webview entry bundles to `dist/webview/`. `apps/showcase` is the static website for livemessenger.flownie.com: a simulated Kiro IDE running the same `MessengerApp` with Demo Mode, plus a browser lobby client that lets a visitor join the live global lounge as a guest to try chat and Nudge.

## Functional requirements (EARS)

### Messenger app
1. THE app SHALL communicate with its host only through `HostPort.post(WebviewToHost)` and `HostPort.subscribe(HostToWebview)`, and the webview port SHALL drop every incoming message that fails `isHostToWebview`.
2. WHEN the app mounts, THE app SHALL post `{ type: 'ready' }` once.
3. THE app SHALL render the top status menu with `Auto: Open While Kiro Works`, `Online`, `Busy` and `Appear Offline`, show the effective status orb, and post `status/setMode` on selection.
4. THE app SHALL render Kiro Crew buddies in two groups (`Kiro Windows`, `Crew & Workflows`) with status orb, seeded avatar, display name, personal message and an animated "typing..." indicator while `typing` is true.
5. WHEN a `crew/event` of kind `signedIn` arrives, THE app SHALL show a slide-in toast "<name> has signed in" and play the sign-in sound.
6. WHEN a `nudge` crew event or `net/nudge` arrives, THE app SHALL shake the panel for 600 ms and play the buzz sound, at most once per 10 s, and SHALL show a flash instead of the shake when reduced motion is preferred.
7. WHEN a `summary` crew event arrives, THE app SHALL show a summary card with tool counts per category, up to 8 file names plus "+N more", test pass/fail counts and duration, dismissible, keeping at most 5.
8. WHEN `allFinished` arrives, THE app SHALL play the finished chime and show "Kiro finished. Focus shield is back on." while the mode is Auto.
9. WHILE the network is disabled, THE app SHALL show the opt-in card explaining that only the @handle, status and typed messages are sent, with a button that posts `net/optIn`.
10. WHILE the network is enabled without a handle, THE app SHALL show a handle claim form that validates with `normalizeHandle` before posting `net/claimHandle`.
11. WHILE connected and Available, THE app SHALL show the Lounge with members, messages and a composer with a live 280 counter that blocks sending when `sanitizeChatText` fails; WHILE Busy, THE app SHALL show the focus shield notice instead of the Lounge.
12. THE app SHALL provide contacts (list with presence, incoming requests with accept/decline, search when visible, add, remove, block, unblock), direct chats with contacts, a Nudge button per contact and per lounge member who allows Nudges, and toggles for directory visibility and allow Nudges.
13. WHEN `net/notice` arrives, THE app SHALL show a short human message for the code (for `cooldown` and `rate_limited` including the seconds left) for 4 s.
14. THE app SHALL show the setup card when the host reports `install` other than `current` in the webview surface, listing every path and offering Install, Update or Remove, and an untrusted-workspace or Node-missing notice when those apply.
15. THE app SHALL play sounds only when the `sound` setting is on, create the `AudioContext` lazily and resume it on the first pointer or key event.

### Demo Mode
16. WHILE Demo Mode is active, THE app SHALL replace host crew data with a looping scripted scenario (at least two windows and two workflow subagents, live tools, typing, a failing test Nudge, a summary card, a sign-in, an `allFinished`) and SHALL mark the panel with a "Demo" ribbon.
17. WHILE Demo Mode is active and the network is disabled, THE demo SHALL simulate a Lounge with scripted members who answer messages and Nudges locally, and SHALL send nothing to the host for those actions.

### Showcase
18. THE showcase SHALL present the product, embed a simulated Kiro IDE window whose side panel runs `MessengerApp` in Demo Mode, and work as static files served from its own origin.
19. WHEN the visitor chooses to join the live lounge, THE showcase SHALL connect to `ws(s)://<own host>/ws` as a guest, and SHALL support Lounge chat, Nudge, allow-Nudges toggle and block, and report DMs, search and contacts as not available for guests.
20. THE showcase lobby client SHALL apply the protocol sanitizer and client-side limits before sending and SHALL reconnect with backoff from 2 s to 30 s.

## Non-functional requirements

- No remote URLs, `fetch`, `WebSocket`, `innerHTML` or `dangerouslySetInnerHTML` in `packages/ui/src` (audit `webview-no-remote`). The showcase may link only to the repository and homepage and opens a WebSocket only in `src/lobby/lobbyClient.ts`.
- All visuals procedural SVG/CSS; all sounds Web Audio synthesized (`.kiro/steering/retro-art-audio.md`).
- Usable from 240 px to 600 px panel width; keyboard accessible with visible focus; text contrast at least 4.5:1 on the canvas palette.
- Webview bundle (`webview.js` + `webview.css`) under 400 KB minified.

## Acceptance criteria

1. Reducer tests: each `HostToWebview` type updates state as specified; message lists are capped (lobby 200, each DM 100).
2. Effects tests: two nudges 3 s apart produce one shake; sounds are suppressed when `sound` is false.
3. A rendered `Composer` disables Send for 281 characters and shows `280/280` at the limit.
4. Rendering `StatusMenu` and choosing Busy posts `{ type: 'status/setMode', mode: 'busy' }`.
5. `createVsCodePort` drops `{ type: 'crew/snapshot', buddies: 'x' }` and delivers a valid snapshot.
6. Demo engine with a fake scheduler emits sign-in, typing, nudge, summary and allFinished within one loop; `withDemo` drops real `crew/snapshot` while active.
7. The sound engine with a fake `AudioContext` creates oscillators for each sound and nothing when disabled or suspended.
8. `Avatar` renders identical markup for the same seed and different markup for different seeds.
9. Showcase host with a fake lobby client: `net/optIn` connects as guest, `net/sendDm` produces a `guest_forbidden` notice; lobby client with a fake `WebSocket` sends a guest hello after the challenge.
10. `npm run build -w packages/ui` writes `dist/webview/webview.js` and `webview.css`; `npm run build -w apps/showcase` writes `dist/index.html`, `showcase.js`, `showcase.css`, `favicon.svg`.
11. `npm run test` passes for both packages and `npm run audit` is clean.

## Out of scope

- Extension host code and real VS Code APIs (extension-host track), the relay (net track), localization (English only), custom emoticon packs, file transfer, voice.
