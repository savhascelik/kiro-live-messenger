# UI (webview + web showcase): design

## Overview

`MessengerApp` is a React 19 component tree driven by one reducer. Its only boundary is a `HostPort`; the webview supplies a port over `acquireVsCodeApi().postMessage`, the showcase supplies a simulated host plus a real guest lobby client, and Demo Mode wraps any port. Side effects (sounds, shake, toasts) are computed by a pure `effectsFor` function and executed by a thin hook, so almost everything is unit tested without a DOM. Stack: TypeScript, React 19.3.1 + react-dom (automatic JSX), plain CSS files imported from components and bundled by esbuild, Web Audio, Vitest + happy-dom. No router, no state library, no CSS framework.

## Port

```ts
// packages/ui/src/port.ts
export interface HostPort {
  post(msg: WebviewToHost): void;
  subscribe(listener: (msg: HostToWebview) => void): () => void;
}
```

`webview/vscodePort.ts`: `createVsCodePort(api: { postMessage(m: unknown): void }, target: Pick<Window, 'addEventListener' | 'removeEventListener'>)`. Incoming: `message` events whose `data` passes `isHostToWebview`; everything else is dropped silently. Outgoing: `post` checks `isWebviewToHost` (a failing message is a programmer error; drop it and `console.warn` once in development builds only). `webview/main.tsx` calls `acquireVsCodeApi()` exactly once, renders `<MessengerApp port={port} surface="webview" />` into `#root`.

## State

`state/types.ts`:

```ts
interface UiState {
  ready: boolean; version: string; selfName: string; surface: 'webview' | 'showcase';
  settings: UiSettings; demoActive: boolean; setup: SetupState | null;
  crew: { buddies: CrewBuddyView[]; activity: CrewActivity };
  status: StatusState | null;
  net: { contacts: UserPresence[]; requestsIn: string[]; blocked: string[];
         lobby: { members: UserPresence[]; messages: ChatMsg[] };       // messages max 200
         dms: Record<string, ChatMsg[]>;                                 // per handle, max 100
         unread: Record<string, number>; search: { query: string; results: UserPresence[] } };
  view: { tab: 'crew' | 'lounge' | 'contacts'; chat: string | null; menuOpen: boolean };
  summaries: SummaryCard[];      // newest first, max 5
  toasts: { id: number; text: string; at: number }[];   // max 3
  notice: { text: string; level: 'info' | 'error'; at: number } | null;
}
type Action = { kind: 'host'; msg: HostToWebview } | { kind: 'ui'; ui: UiAction };
type UiAction = { type: 'tab'; tab } | { type: 'openChat'; chat: string | null } | { type: 'menu'; open: boolean }
  | { type: 'dismissSummary'; index: number } | { type: 'dismissToast'; id: number } | { type: 'clearNotice' };
```

`state/reduceHost.ts` and `state/reduceUi.ts` are pure; `state/reducer.ts` combines them. `net/message` for a DM goes to `dms[own ? msg.to : msg.from]` and bumps `unread` unless that chat is open. `net/presence` updates the user in contacts and lobby members. `state/notices.ts` maps every `NoticeCode` to an English sentence (`cooldown` → "You can nudge them again in N s.").

`state/effects.ts`: `effectsFor(msg, state, lastShakeAt, now): Effect[]` with `Effect = { sound: 'signIn' | 'message' | 'nudge' | 'finished' } | { shake: true }`. Rules: `signedIn` → signIn; `nudge`/`net/nudge` → nudge + shake only if `now - lastShakeAt >= NUDGE_RECEIVE_MIN_GAP_MS`; incoming (not own) `net/message` → message; `allFinished` → finished. No sound effects when `settings.sound` is false.

`app/MessengerApp.tsx`: `useReducer`, `useEffect` subscribe on mount and `post({ type: 'ready' })`, `app/useEffectsRunner.ts` executes effects (sound engine, adds `klm-shake` class on the root for 600 ms, or `klm-flash` when `matchMedia('(prefers-reduced-motion: reduce)')` matches).

## Components (`packages/ui/src/components/`)

| Folder | Files |
| --- | --- |
| `chrome/` | `Window.tsx` (Luna frame, title bar with mascot and "Kiro Live Messenger"), `Tabs.tsx` (Crew, Lounge, Contacts with unread badges), `DemoRibbon.tsx`, `Toasts.tsx`, `NoticeBar.tsx` |
| `status/` | `SelfHeader.tsx` (avatar, handle or "Appear Offline", editable personal message posting `net/setPersonalMessage` on blur/Enter), `StatusMenu.tsx` |
| `crew/` | `CrewList.tsx` (two groups, collapsible), `BuddyRow.tsx`, `TypingDots.tsx`, `SummaryCardView.tsx`, `FinishedBanner.tsx` |
| `net/` | `OptInCard.tsx`, `HandleClaim.tsx`, `LoungeView.tsx`, `FocusShield.tsx`, `ChatView.tsx`, `MessageList.tsx`, `Composer.tsx`, `ContactsView.tsx`, `ContactRow.tsx`, `SearchBox.tsx`, `PrivacyToggles.tsx` |
| `setup/` | `SetupCard.tsx` (paths list, Install / Update / Remove buttons posting `setup/*`, untrusted and Node notices) |

`StatusMenu` labels: `Auto: Open While Kiro Works`, `Online`, `Busy`, `Appear Offline`; the trigger shows the orb of `status.effective` and, in Auto, the suffix `(Kiro working)` or `(focus shield)`. `Composer`: textarea, live counter `n/280` using `codePointLength`, Send disabled when `sanitizeChatText` is not ok (the reason is shown under the field), Enter sends, Shift+Enter newline, Nudge button. Tabs: Crew always; Lounge and Contacts show `OptInCard` when the network is disabled, `HandleClaim` when enabled without handle, `FocusShield` (Lounge only) when effective is `busy`. When the effective status turns `online` the host joins the lobby; the UI only renders.

Text rendering is React text nodes only; `white-space: pre-wrap` for messages. Display names and messages are never used as HTML, URLs or style values.

## SVG and styles

`svg/hash.ts` (FNV-1a 32-bit), `svg/palette.ts` (colors from the art steering), `svg/StatusOrb.tsx` (radial gradient circle with highlight; ids made unique with `useId`), `svg/Avatar.tsx` (seeded: hue from hash, one of 4 head shapes, one of 4 accessories, 2-color gradient tile, rounded frame), `svg/KiroGhost.tsx` (mascot: rounded ghost body, two eyes, glow filter), `svg/icons.tsx` (nudge zigzag, send arrow, search, gear, plus, block, close, chevron). Styles: `styles/base.css` (variables, font stack `system-ui, sans-serif`, focus ring), `styles/luna.css` (title bar, frame, glass buttons), `styles/list.css`, `styles/chat.css`, `styles/cards.css`, `styles/effects.css` (`klm-shake` keyframes ±6 px over 600 ms, `klm-flash`, typing dots, toast slide; all disabled under reduced motion). Setup and opt-in cards use `--vscode-*` variables with fallbacks for the showcase.

## Audio (`audio/`)

`recipes.ts`: data only, `Record<SoundName, Note[]>` with `Note = { type: OscillatorType | 'noise'; freq: number; start: number; dur: number; gain: number; tremoloHz?: number; lowpassHz?: number }`, values from the art steering (sign-in E5 659.25 Hz then B5 987.77 Hz; message A5 880 Hz triangle; nudge 55 Hz square with 18 Hz tremolo plus noise low-passed at 900 Hz; finished G5 783.99, E5 659.25, C5 523.25). `engine.ts`: `createSoundEngine({ createContext: () => AudioContextLike | null })` returns `{ play(name), unlock(), setEnabled(b) }`; it creates the context on first `unlock()` or `play()`, skips playback while `state !== 'running'`, schedules each note with an attack of 10 ms and exponential release, peak gain at most 0.25, and builds noise from a 0.5 s random buffer created once. `useEffectsRunner` calls `unlock()` on the first `pointerdown` or `keydown` on the window.

## Demo Mode (`demo/`)

`script.ts`: a 60 s loop as data, `DemoStep = { at: number; msg: HostToWebview }[]`, built from helper functions that produce `crew/snapshot` and `crew/event` messages. Cast: `Kiro @ my-app` (self, user prompt, write/shell tools, failing test at 18 s → nudge, passing test at 30 s, Stop at 34 s → summary), `Kiro @ api-server` (signs in at 5 s, reads and web tools, Stop at 50 s), `Crew wf_demo42 · sess_7f3a91c2` and `Crew wf_demo42 · sess_b81e04d9` (workflow subagents with workflow tools, finishing at 40 s and 46 s), `allFinished` at 54 s. Lounge cast (only when the network is disabled): `@pixel_pam`, `@byte_bob`, `@null_nora` with scripted messages every ~8 s.

`engine.ts`: `createDemoEngine({ schedule(fn, ms): () => void, now(): number })` with `start(sink)`, `stop()`; loops forever; emits a fresh full snapshot at each step so late subscribers recover. `withDemo.ts`: `withDemo(port, engine): HostPort` tracks `demoActive` from `init`/`settings` messages and `status.network.enabled`. While active it drops host `crew/*` messages and forwards demo ones. While active and the network is disabled it also forwards demo `net/lobby`, `net/message` and `status` (an online fake state with handle `you (demo)`), and answers `net/sendLobby` (echo as own message, scripted reply after 1.5 s), `net/nudge` (info notice "Nudge sent", the demo member nudges back after 2 s), `status/setMode` (local); all other outgoing messages pass through to the real port. Demo handles end with ` (demo)` in display only.

## Showcase (`apps/showcase/src/`)

| File | Responsibility |
| --- | --- |
| `index.html` | static shell: `#root`, `showcase.css`, `favicon.svg`, `<script type="module" src="./showcase.js">`, no inline script or style. No CSP meta tag: the relay sends the CSP header (a meta CSP would intersect with it and some browsers do not match `ws:` with `'self'`). |
| `favicon.svg` | our ghost mascot |
| `main.tsx` | render `ShowcasePage` |
| `page/ShowcasePage.tsx` | hero, IDE frame, "Join the live lounge" call to action, feature and privacy sections, footer links (repository, homepage) |
| `page/IdeFrame.tsx`, `page/FakeEditor.tsx` | simulated Kiro IDE: activity bar, editor with typed-out sample lines driven by demo activity, side panel with `MessengerApp` (`surface="showcase"`) |
| `host/showcaseHost.ts` | `createShowcaseHost({ lobby, openUrl })`: a `HostPort` that answers `ready` with `init` (selfName `my-app`, demo active, sound on), keeps `StatusState` (mode starts `online`, network disabled until opt-in), maps lobby client events to `HostToWebview` with `serverFrameToWebview`, handles `net/optIn` (connect as guest), `net/lobbyJoin/Leave`, `net/sendLobby`, `net/nudge`, `net/setPrefs` (allowNudges), `net/block`/`unblock`, `status/setMode` (`busy` → status busy + leave lounge, `offline` → disconnect, `online`/`auto` → online + join), `openExternal`; answers `net/sendDm`, `net/search`, `net/contact*`, `net/claimHandle` with notice `guest_forbidden`, and `setup/*` with an info notice |
| `lobby/lobbyClient.ts` | browser `WebSocket` to `(location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws'`; on `challenge` sends guest `hello` (`client: 'web'`); parses with `parseServerFrame`; `OutboundGuard`-like limits built from protocol `TokenBucket`, `CooldownMap`, `sanitizeChatText`; backoff 2 s doubling to 30 s; ping every 25 s; constructor accepts `{ createSocket, setTimeout, clearTimeout, now, location }` for tests |
| `showcase.css` | page layout (hero, frame), imports nothing remote |

`build.mjs` (showcase): typecheck, `bundle({ entryPoints: ['src/main.tsx'], outfile: 'dist/showcase.js', platform: 'browser', format: 'esm', target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } })`, copy `src/index.html` and `src/favicon.svg` into `dist/`. The CSS bundle `dist/showcase.css` comes from imported CSS.

## Build (ui)

`packages/ui/build.mjs`: typecheck, `bundle({ entryPoints: ['src/webview/main.tsx'], outfile: 'dist/webview/webview.js', platform: 'browser', format: 'esm', target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, minify: true })`; esbuild writes `dist/webview/webview.css`. `package.json` `exports`: `{ ".": "./src/index.ts" }`. `index.ts` exports `MessengerApp`, `HostPort`, `createDemoEngine`, `withDemo`, `createSoundEngine`.

## Error handling

| Operation | Failure | Recoverable | Result | Logged |
| --- | --- | --- | --- | --- |
| Incoming host message | fails guard | yes | dropped | no |
| `AudioContext` creation/resume | throws or stays suspended | yes | sounds skipped | no |
| Render error in a subtree | exception | yes | `ErrorBoundary` around each tab shows "Something went wrong in this tab" with a Retry button | `console.error` in development only |
| Showcase socket | close/error | yes | state `reconnecting`, notice `connection_lost`, backoff | no |
| Showcase frame | fails parser | yes | dropped | no |
| Composer input | sanitizer refuses | yes | Send disabled with reason text | no |

## Invariants and ownership

- The webview never opens network connections: owned by this package (no network code) and enforced by the CSP (extension host) and the `webview-no-remote` audit.
- Displayed limits match server limits because both use protocol constants; the relay remains the authority.
- Nudge shake rate (1 per 10 s) is owned by `effectsFor`, so both surfaces behave the same.

## Testing

Unit (`packages/ui/test/`): `reduceHost.test.ts`, `reduceUi.test.ts`, `effects.test.ts`, `notices.test.ts`, `vscodePort.test.ts`, `audioEngine.test.ts` (fake context recording `createOscillator`/`createGain` calls), `recipes.test.ts`, `avatar.test.tsx` (`renderToStaticMarkup`), `demoEngine.test.ts` and `withDemo.test.ts` (fake scheduler). Component tests (happy-dom, `createRoot` + `act` from React): `composer.test.tsx`, `statusMenu.test.tsx`, `crewList.test.tsx`, `optIn.test.tsx`, `setupCard.test.tsx`. Showcase (`apps/showcase/test/`): `showcaseHost.test.ts`, `lobbyClient.test.ts` (fake socket), `page.test.tsx` smoke render.
