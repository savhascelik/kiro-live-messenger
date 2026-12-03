---
inclusion: always
---

# Tech stack and commands (locked for 1.0.0)

## Toolchain

| Concern | Choice (exact pin) |
| --- | --- |
| Runtime | Node 24 (dev and Docker), extension host target `node20` |
| Package manager | npm 11 workspaces (`packageManager: npm@11.0.0`). pnpm and yarn are not used. |
| Language | TypeScript 5.9.3, `strict`, ESM (`"type": "module"`) everywhere |
| Bundler | esbuild 0.28.2 (the only bundler) |
| Test runner | Vitest 5.1.2 with Vite 8.4.1, `happy-dom` 21.0.4 for DOM tests |
| UI | React 19.3.1 + react-dom 19.3.1 (JSX automatic runtime) |
| WebSocket | `ws` 8.18.3 (relay server and Extension Host client) |
| Packaging | `@vscode/vsce` 3.9.2 (`createVSIX` API), `@resvg/resvg-js` 2.6.2 for the icon PNG |

No third-party AI SDK, no telemetry SDK, no CSS framework, no icon font, no audio files.

## Layout

```
packages/protocol    @kiro-live-messenger/protocol    shared types, guards, limits, sanitizer
packages/crew-core   @kiro-live-messenger/crew-core   recorder, hook installer, stream watcher, crew model, status machine
packages/net-client  @kiro-live-messenger/net-client  Extension Host relay client and Ed25519 identity
packages/ui          @kiro-live-messenger/ui          React messenger UI, SVG, Web Audio, demo, webview bundle
apps/relay           @kiro-live-messenger/relay       WebSocket relay + static showcase server, Dockerfile
apps/showcase        @kiro-live-messenger/showcase    web showcase (Kiro simulation + browser contacts client)
apps/extension       @kiro-live-messenger/extension   VS Code/Kiro extension host
scripts/audit        repo audits (line limit, privacy, CSP, BOM)
scripts/hooks        project Kiro hook scripts
scripts/release      icon render, vsix staging and packaging
```

Library packages are source-only: `exports` points at `./src/index.ts`; consumers bundle the source. No library emits `.d.ts`.

## Commands (identical in every package)

| Script | Command |
| --- | --- |
| `build` | `node build.mjs` (esbuild); libraries without a bundle run `tsc -p tsconfig.json --noEmit` |
| `typecheck` | `tsc -p tsconfig.json --noEmit` |
| `test` | `vitest run` |

Root: `npm ci`, `npm run build` (fixed order: protocol, crew-core, net-client, ui, showcase, relay, extension), `npm run typecheck`, `npm test` (Vitest projects over `packages/*` and `apps/*`), `npm run audit`, `npm run verify` (all four), `npm run docker:build`, `npm run package`.

Single package: `npm run test -w packages/crew-core`, `npm run build -w apps/relay`.

## Dependency freeze

All dependencies of all packages are declared by the scaffold and locked in `package-lock.json`. Tracks never run `npm install <pkg>`, never edit `dependencies`/`devDependencies`/`name`/`version` in any `package.json`, and never edit `package-lock.json`. Use `npm ci` only. If a dependency is truly missing, stop and report it.
