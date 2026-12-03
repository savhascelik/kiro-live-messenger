---
inclusion: always
---

# Webview rules

## Strict zero-remote CSP

The panel is a `WebviewViewProvider` in the Activity Bar container `kiroLiveMessenger`, view id `kiroLiveMessenger.panel`, with `retainContextWhenHidden: true`. Its HTML carries exactly this CSP (`<cspSource>` is `webview.cspSource`, `<nonce>` is 32 random bytes base64 per document):

```text
default-src 'none'; img-src <cspSource> data: blob:; media-src <cspSource> data: blob:; font-src <cspSource>; style-src <cspSource> 'unsafe-inline'; script-src 'nonce-<nonce>' <cspSource>; connect-src <cspSource>
```

- One `<script type="module" nonce="...">` for `dist/webview/webview.js` and one stylesheet `dist/webview/webview.css`.
- `localResourceRoots` is only the extension's `dist/webview` folder. `enableScripts: true`, no command URIs.
- Never `unsafe-eval`, `wasm-unsafe-eval`, remote origins, remote fonts, CDN scripts, `fetch` to the internet or `WebSocket` in the webview.
- Webview source (`packages/ui/src`) contains no `http://`, `https://`, `ws://` or `wss://` literals. Links to the homepage are opened by the host (`openExternal` message).

## Typed postMessage bridge

- The message unions `HostToWebview` and `WebviewToHost` live in `packages/protocol/src/webview.ts`.
- Both sides validate every received message with `isHostToWebview` / `isWebviewToHost` and silently drop anything that fails. Never trust `event.data` shape.
- Strings crossing the bridge are length-checked by the guards. No HTML from messages is ever injected (`innerHTML` and `dangerouslySetInnerHTML` are banned).

## Panel styling

The messenger canvas has its own Luna/Aero palette. Setup and consent cards use `--vscode-*` theme variables so they stay readable in every theme. No icon fonts; every icon is procedural SVG.

## Audio

Web Audio only, `AudioContext` created lazily and resumed on the first pointer or key event. If it stays suspended, sounds are skipped silently.
