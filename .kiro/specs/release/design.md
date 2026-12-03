# Release 1.0.0: design

## Overview

Release logic lives in small Node scripts under `scripts/release/`, each doing one thing and runnable alone; `package-vsix.mjs` chains them. Inputs are the existing build outputs and esbuild metafiles; outputs are the PNG icon, the notices file, the stage folder, the vsix and a verification report. Stack: Node 24 ESM scripts, `@vscode/vsce` 3.9.2 `createVSIX`, `@resvg/resvg-js` 2.6.2, Docker CLI. No new dependencies.

## Scripts (`scripts/release/`)

| Script | Does |
| --- | --- |
| `render-icon.mjs` | `new Resvg(svgText, { fitTo: { mode: 'width', value: 128 }, background: 'rgba(0,0,0,0)' }).render().asPng()` → `apps/extension/media/icon.png` |
| `build-prod.mjs` | spawns `npm run build` with `NODE_ENV=production` in `env` (`shell: true` on win32), inherits stdio, exits with its code |
| `notices.mjs` | reads `*/dist/meta-*.json` of `packages/crew-core`, `packages/ui`, `apps/showcase`, `apps/relay`, `apps/extension`; collects inputs under `node_modules/`, resolves each package root (`node_modules/<name>` or `node_modules/@scope/name`), reads `package.json` `license` and the first of `LICENSE`, `LICENSE.md`, `LICENSE.txt`, `license`; enforces the allowlist; writes `THIRD_PARTY_NOTICES.md` (sorted by name, with the bundles each package ships in) |
| `manifest.mjs` | `toShippingManifest(devManifest)` (pure) |
| `stage-vsix.mjs` | clean `apps/extension/dist/vsix-stage/`, copy the files of requirement 5, write the shipping manifest |
| `zip-read.mjs` | minimal ZIP central-directory reader (`listEntries(buf)`, `readEntry(buf, name)` with `zlib.inflateRawSync`) |
| `verify-vsix.mjs` | checks requirement 8 and the PNG size from the IHDR chunk (bytes 16-23 of `media/icon.png` inside the archive under `extension/`) |
| `package-vsix.mjs` | `stage-vsix` then `createVSIX({ cwd: stage, packagePath: <root>/kiro-live-messenger-1.0.0.vsix, dependencies: false })`, then `verify-vsix` |
| `docker-smoke.mjs` | `docker build` (via `npm run docker:build`), `docker run -d --rm -p 18080:8080 --name klm-smoke kiro-live-messenger-relay:1.0.0`, poll `http://127.0.0.1:18080/healthz` for up to 20 s, fetch `/`, `docker stop klm-smoke`; on a daemon error it runs `docker build --check -f apps/relay/Dockerfile .` and prints `docker daemon unavailable, Dockerfile checked` |

Scripts are tested where pure: `scripts/release/test/manifest.test.mjs` and `zip-read.test.mjs` (a tiny zip built in the test with stored entries) run in the root `scripts` Vitest project.

## Shipping manifest

`toShippingManifest(dev)` copies `engines`, `main`, `activationEvents`, `contributes`, `capabilities` from the dev manifest and sets: `name: 'kiro-live-messenger'`, `displayName: 'Kiro Live Messenger'`, `description: 'A retro desktop-messenger side panel for Kiro: your Kiro windows and workflow crew as live buddies, plus opt-in private 1:1 contacts with chat and Nudges.'`, `version: '1.0.0'`, `publisher: 'savhascelik'`, `license: 'MIT'`, `icon: 'media/icon.png'`, `galleryBanner: { color: '#0a58c9', theme: 'dark' }`, `categories: ['Other', 'Visualization']`, `keywords: ['kiro', 'messenger', 'retro', 'hooks', 'presence', 'chat', 'nudge']`, `repository: { type: 'git', url: 'https://github.com/savhascelik/kiro-live-messenger.git' }`, `homepage: 'https://livemessenger.flownie.com'`, `bugs: { url: 'https://github.com/savhascelik/kiro-live-messenger/issues' }`. Nothing else is copied, so `private`, `type`, `scripts` and dependency fields cannot leak.

## Icon

`icon.svg`, viewBox `0 0 128 128`: rounded-square Aero glass tile (blue vertical gradient `#3d8eed` → `#0a58c9`, white highlight ellipse on the top half), our white ghost mascot with two dark eyes in the center, and a small green status orb at the lower right. Only basic shapes, gradients and one blur filter, which resvg supports.

## Docs

`README.md` (root): what it is, the two buddy groups, privacy summary (network off by default, data sent), install from vsix, development commands, relay deployment pointer, license. `apps/extension/README.md`: marketplace page (features, privacy, settings table, commands, the hook paths it writes, how to remove). `apps/extension/CHANGELOG.md`: 1.0.0 entry. All links absolute.

## Error handling

| Step | Failure | Result |
| --- | --- | --- |
| render-icon | SVG parse error | exit 1 with the resvg message |
| notices | missing metafile | exit 1 `run the production build first` |
| notices | disallowed or missing license | exit 1 naming the package; no file written |
| stage | missing input file | exit 1 `missing stage input: <path>` |
| createVSIX | vsce error | exit 1 with the vsce message (the missing `.vscodeignore` warning is expected and ignored) |
| verify | any check | exit 1 listing every failed check |
| docker-smoke | build fails with daemon running | exit 1 |
| docker-smoke | daemon unavailable | `docker build --check`; exit with its code; the reason is printed for the final report |

## Order of work

`npm ci` → `node scripts/release/render-icon.mjs` → `node scripts/release/build-prod.mjs` → `node scripts/release/notices.mjs` → `npm run package` → `node scripts/release/docker-smoke.mjs` → `npm run verify` → repo-wide grep for forbidden references (run from the shell; the patterns are not stored in the repo) → commits → `git status --porcelain` empty. Long commands redirect output to `.agents/logs/`.
