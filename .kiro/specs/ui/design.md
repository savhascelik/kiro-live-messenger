# UI (webview + web showcase): design

## Overview

`MessengerApp` is a React 19 component tree driven by one reducer. Its only boundary is a `HostPort`; the webview supplies a port over `acquireVsCodeApi().postMessage`, the showcase supplies a simulated host plus a real browser relay client with its own WebCrypto key, and Demo Mode wraps any port. Side effects (sounds, shake, toasts) are computed by a pure `effectsFor` function and executed by a thin hook, so almost everything is unit tested without a DOM. Stack: TypeScript, React 19.3.1 + react-dom (automatic JSX), plain CSS files imported from components and bundled by esbuild, Web Audio, Vitest + happy-dom. No router, no state library, no CSS framework.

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
         dms: Record<string, ChatMsg[]>;                                 // per handle, max 100
         unread: Record<string, number>; search: { query: string; results: UserPresence[] } };
  view: { tab: 'crew' | 'contacts'; chat: string | null; highlight: string | null; menuOpen: boolean };
  summaries: SummaryCard[];      // newest first, max 5
  toasts: { id: number; text: string; at: number }[];   // max 3
  notice: { text: string; level: 'info' | 'error'; at: number } | null;
}
type Action = { kind: 'host'; msg: HostToWebview } | { kind: 'ui'; ui: UiAction };
type UiAction = { type: 'tab'; tab } | { type: 'openChat'; chat: string | null } | { type: 'menu'; open: boolean }
  | { type: 'dismissSummary'; index: number } | { type: 'dismissToast'; id: number } | { type: 'clearNotice' };
```

`state/reduceHost.ts` and `state/reduceUi.ts` are pure; `state/reducer.ts` combines them. `net/message` for a DM goes to `dms[own ? msg.to : msg.from]` and bumps `unread` unless that chat is open. `net/presence` updates the user in contacts. `state/notices.ts` maps every `NoticeCode` to an English sentence (`cooldown` → "You can nudge them again in N s.").

`state/effects.ts`: `effectsFor(msg, state, lastShakeAt, now): Effect[]` with `Effect = { sound: 'signIn' | 'message' | 'nudge' | 'finished' } | { shake: true }`. Rules: `signedIn` → signIn; `nudge`/`net/nudge` → nudge + shake only if `now - lastShakeAt >= NUDGE_RECEIVE_MIN_GAP_MS`; incoming (not own) `net/message` → message; `allFinished` → finished. No sound effects when `settings.sound` is false.

`app/MessengerApp.tsx`: `useReducer`, `useEffect` subscribe on mount and `post({ type: 'ready' })`, `app/useEffectsRunner.ts` executes effects (sound engine, adds `klm-shake` class on the root for 600 ms, or `klm-flash` when `matchMedia('(prefers-reduced-motion: reduce)')` matches).

## Components (`packages/ui/src/components/`)

| Folder | Files |
| --- | --- |
| `chrome/` | `Window.tsx` (Luna frame, title bar with mascot and "Kiro Live Messenger"), `Tabs.tsx` (Crew, Contacts with an unread badge for messages and requests), `DemoRibbon.tsx`, `Toasts.tsx` (clickable slide-up alerts), `NoticeBar.tsx`, `StatusStrip.tsx`, `SigningIn.tsx` |
| `status/` | `SelfHeader.tsx` (avatar, handle or "Appear Offline", editable personal message posting `net/setPersonalMessage` on blur/Enter), `StatusMenu.tsx` |
| `crew/` | `CrewList.tsx` (two groups, collapsible), `BuddyRow.tsx`, `TypingDots.tsx`, `SummaryCardView.tsx`, `FinishedBanner.tsx` |
| `net/` | `OptInCard.tsx`, `HandleClaim.tsx`, `FocusShield.tsx`, `ChatView.tsx`, `MessageList.tsx`, `Composer.tsx`, `ContactsView.tsx`, `ContactRow.tsx`, `SearchBox.tsx`, `PrivacyToggles.tsx` |
| `setup/` | `SetupCard.tsx` (paths list, Install / Update / Remove buttons posting `setup/*`, untrusted and Node notices) |

`StatusMenu` labels: `Auto: Open While Kiro Works`, `Online`, `Busy`, `Appear Offline`; the trigger shows the orb of `status.effective` and, in Auto, the suffix `(Kiro working)` or `(focus shield)`. `Composer`: textarea, live counter `n/280` using `codePointLength`, Send disabled when `sanitizeChatText` is not ok (the reason is shown under the field), Enter sends, Shift+Enter newline, Nudge button. Tabs: Crew always; Contacts shows `OptInCard` when the network is disabled, `HandleClaim` when enabled without handle, `FocusShield` when Appear Offline or connecting.

Text rendering is React text nodes only; `white-space: pre-wrap` for messages. Display names and messages are never used as HTML, URLs or style values.

## SVG and styles

`svg/hash.ts` (FNV-1a 32-bit), `svg/palette.ts` (colors from the art steering), `svg/StatusOrb.tsx` (radial gradient circle with highlight; ids made unique with `useId`), `svg/Avatar.tsx` (seeded: hue from hash, one of 4 head shapes, one of 4 accessories, 2-color gradient tile, rounded frame), `svg/KiroGhost.tsx` (mascot: rounded ghost body, two eyes, glow filter), `svg/icons.tsx` (nudge zigzag, send arrow, search, gear, plus, block, close, chevron). Styles: `styles/base.css` (variables, font stack `system-ui, sans-serif`, focus ring), `styles/luna.css` (title bar, frame, glass buttons), `styles/list.css`, `styles/chat.css`, `styles/cards.css`, `styles/effects.css` (`klm-shake` keyframes ±6 px over 600 ms, `klm-flash`, typing dots, toast slide; all disabled under reduced motion). Setup and opt-in cards use `--vscode-*` variables with fallbacks for the showcase.

## Audio (`audio/`)

`recipes.ts`: data only, `Record<SoundName, Note[]>` with `Note = { type: OscillatorType | 'noise'; freq: number; start: number; dur: number; gain: number; tremoloHz?: number; lowpassHz?: number }`, values from the art steering (sign-in E5 659.25 Hz then B5 987.77 Hz; message A5 880 Hz triangle; nudge 55 Hz square with 18 Hz tremolo plus noise low-passed at 900 Hz; finished G5 783.99, E5 659.25, C5 523.25). `engine.ts`: `createSoundEngine({ createContext: () => AudioContextLike | null })` returns `{ play(name), unlock(), setEnabled(b) }`; it creates the context on first `unlock()` or `play()`, skips playback while `state !== 'running'`, schedules each note with an attack of 10 ms and exponential release, peak gain at most 0.25, and builds noise from a 0.5 s random buffer created once. `useEffectsRunner` calls `unlock()` on the first `pointerdown` or `keydown` on the window.

## Demo Mode (`demo/`)


`withDemo(port, engine)` replaces the host crew while `demoActive` is true and never touches the network. When it turns false the engine stops (no timer survives), the latest real crew snapshot (or an empty one) is emitted, and the reducer drops demo summaries, alerts and the finished banner.

## Showcase (`apps/showcase/src/`)

| File | Responsibility |
| --- | --- |
| `index.html` | static shell: `#root`, `showcase.css`, `favicon.svg`, `<script type="module" src="./showcase.js">`, no inline script or style. No CSP meta tag: the relay sends the CSP header (a meta CSP would intersect with it and some browsers do not match `ws:` with `'self'`). |
| `favicon.svg` | our ghost mascot |
| `main.tsx` | render `ShowcasePage` |
| `page/ShowcasePage.tsx` | hero, IDE frame, "Go live and claim a @handle" call to action, feature and privacy sections, footer links (repository, homepage) |
| `page/IdeFrame.tsx`, `page/FakeEditor.tsx` | simulated Kiro IDE: activity bar, editor with typed-out sample lines driven by demo activity, side panel with `MessengerApp` (`surface="showcase"`) |
| `host/showcaseHost.ts` | `createShowcaseHost({ client, identity, attention, openUrl })`: a `HostPort` for the browser. Demo (default) keeps the network off; `net/optIn` or the Live switch ends the demo and signs in with the browser key. `host/attention.ts` blinks the tab title and shows a browser Notification for messages, requests and Nudges while the tab is hidden. |
| `lobby/lobbyClient.ts`, `lobby/relayClient.ts`, `lobby/webIdentity.ts` | the only browser `WebSocket` (own origin `/ws`); signs the challenge with a WebCrypto Ed25519 key from `localStorage`; sends `dm`, `nudge`, `search` and contact frames after the protocol sanitizer and client-side limits; reconnects with backoff 2 s to 30 s. |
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

Unit (`packages/ui/test/`): `reduceHost.test.ts`, `reduceUi.test.ts`, `effects.test.ts`, `notices.test.ts`, `vscodePort.test.ts`, `audioEngine.test.ts` (fake context recording `createOscillator`/`createGain` calls), `recipes.test.ts`, `avatar.test.tsx` (`renderToStaticMarkup`), `demoEngine.test.ts` and `withDemo.test.ts` (fake scheduler). Component tests (happy-dom, `createRoot` + `act` from React): `composer.test.tsx`, `statusMenu.test.tsx`, `crewList.test.tsx`, `optIn.test.tsx`, `setupCard.test.tsx`. Showcase (`apps/showcase/test/`): `showcaseHost.test.ts`, `relayClient.test.ts` (fake socket), `webIdentity.test.ts` (real WebCrypto), `attention.test.ts`, `page.test.tsx` smoke render.
