# Workspace scaffold: design

## Overview

One npm 11 workspaces repo. Four library packages under `packages/` are source-only (their `exports` point at `src/index.ts`) and three apps under `apps/` produce bundles with esbuild. Every dependency is declared up front so the lockfile never changes during the parallel tracks; that is the main mechanism that keeps worktree merges conflict-free. Directory ownership is disjoint per track, and the root files belong to the scaffold.

Technology stack (locked): Node 24, npm 11.0.0 workspaces, TypeScript 5.9.3 (typecheck only), esbuild 0.28.2 (only bundler), Vitest 5.1.2 + Vite 8.4.1 + happy-dom 21.0.4, React 19.3.1, ws 8.18.3, @vscode/vsce 3.9.2, @resvg/resvg-js 2.6.2.

## Decisions

**Source-only libraries instead of built libraries.** Alternatives were (a) each library emits JS + `.d.ts` and consumers depend on `dist`, or (b) consumers import TypeScript source through `exports`. Option (a) forces build ordering before every test run and creates stale-`dist` bugs across worktrees. Option (b) works with esbuild, Vitest and `tsc --moduleResolution Bundler` without any build step, so we choose (b). Libraries never emit declarations.

**Shared tools at the root, runtime deps in packages.** TypeScript, esbuild, Vitest, Vite, happy-dom, `@types/node`, vsce and resvg are root `devDependencies` (hoisted to every package). Each package lists its runtime dependencies and type packages, plus its workspace dependencies with the exact version `1.0.0` (npm links them; npm has no `workspace:` protocol).

**Vitest projects.** Root `vitest.config.ts` is `defineConfig({ test: { projects: ['packages/*', 'apps/*', { test: { name: 'scripts', environment: 'node', include: ['scripts/**/test/**/*.test.mjs'] } }] } })`. Each package has its own `vitest.config.ts` (`test.name` = short package name, `include: ['test/**/*.test.ts', 'test/**/*.test.tsx']`, `environment` per table below). Running `vitest run` inside a package uses that package's config.

## Root files (scaffold owns)

`package.json`:

```json
{
  "name": "kiro-live-messenger-monorepo", "private": true, "version": "1.0.0", "type": "module",
  "license": "MIT", "packageManager": "npm@11.0.0", "engines": { "node": ">=22.12" },
  "workspaces": ["packages/protocol", "packages/crew-core", "packages/net-client", "packages/ui",
                 "apps/showcase", "apps/relay", "apps/extension"],
  "scripts": {
    "build": "npm run build -w packages/protocol && npm run build -w packages/crew-core && npm run build -w packages/net-client && npm run build -w packages/ui && npm run build -w apps/showcase && npm run build -w apps/relay && npm run build -w apps/extension",
    "typecheck": "npm run typecheck --workspaces",
    "test": "vitest run",
    "audit": "node scripts/audit/run-audits.mjs",
    "verify": "npm run typecheck && npm test && npm run audit && npm run build",
    "docker:build": "docker build -f apps/relay/Dockerfile -t kiro-live-messenger-relay:1.0.0 .",
    "package": "node scripts/release/package-vsix.mjs"
  },
  "devDependencies": {
    "@resvg/resvg-js": "2.6.2", "@types/node": "24.19.4", "@vscode/vsce": "3.9.2",
    "esbuild": "0.28.2", "happy-dom": "21.0.4", "typescript": "5.9.3", "vite": "8.4.1", "vitest": "5.1.2"
  }
}
```

Until the release track exists, `scripts/release/package-vsix.mjs` is a stub that prints "release step not implemented" and exits 1.

Other root files: `tsconfig.base.json`, `vitest.config.ts`, `.npmrc` (`save-exact=true`, `fund=false`, `audit=false`), `.editorconfig` (utf-8, lf, 2 spaces, final newline), `.gitattributes` (`* text=auto eol=lf`, `*.png binary`), `.gitignore` (existing file plus `.data/`), `LICENSE`, `THIRD_PARTY_NOTICES.md` (initial: header plus planned bundled packages react, react-dom, scheduler, ws with full MIT texts; release finalizes), `README.md` stub (release finalizes).

`tsconfig.base.json` compilerOptions: `target ES2022`, `module ESNext`, `moduleResolution Bundler`, `lib ["ES2023"]`, `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck`, `resolveJsonModule`, `noEmit`, `jsx react-jsx`, `types []`.

## Package skeletons (scaffold creates; dependency fields frozen)

| Package dir | name | dependencies | devDependencies | tsconfig `lib` / `types` | Vitest env |
| --- | --- | --- | --- | --- | --- |
| packages/protocol | @kiro-live-messenger/protocol | none | none | ES2023 / [] | node |
| packages/crew-core | @kiro-live-messenger/crew-core | protocol | none | ES2023 / [node] | node |
| packages/net-client | @kiro-live-messenger/net-client | protocol, ws | @types/ws 8.18.2 | ES2023 / [node] | node |
| packages/ui | @kiro-live-messenger/ui | protocol, react, react-dom | @types/react 19.3.3, @types/react-dom 19.3.0 | ES2023, DOM, DOM.Iterable / [] | happy-dom |
| apps/showcase | @kiro-live-messenger/showcase | protocol, ui, react, react-dom | @types/react, @types/react-dom | ES2023, DOM, DOM.Iterable / [] | happy-dom |
| apps/relay | @kiro-live-messenger/relay | protocol, ws | net-client, @types/ws | ES2023 / [node] | node |
| apps/extension | @kiro-live-messenger/extension | protocol, crew-core, net-client, ui | @types/vscode 1.100.0 | ES2023 / [node, vscode] | node |

All are `"private": true`, `"version": "1.0.0"`, `"type": "module"`, `"license": "MIT"`. Libraries set `"exports": { ".": "./src/index.ts" }`. Scripts in every package: `"build": "node build.mjs"`, `"typecheck": "tsc -p tsconfig.json --noEmit"`, `"test": "vitest run"`. Protocol and net-client have no bundle; their `build.mjs` runs `tsc` through the helper's `typecheck()` call. Each tsconfig extends `../../tsconfig.base.json` and includes `src` and `test`.

Stub content for track packages: `src/index.ts` exporting `export {};`, a `build.mjs` that does nothing and exits 0, and `test/smoke.test.ts` asserting `true`. Tracks replace them.

## Shared build helper (scaffold owns `scripts/build/esbuild-common.mjs`)

Exports `bundle(opts)` (wraps `esbuild.build` with `bundle: true`, `sourcemap: 'linked'` unless `production`, `minify` when `process.env.NODE_ENV === 'production'`, `logLevel: 'warning'`, `charset: 'utf8'`, `legalComments: 'none'`, `metafile: true`; writes the metafile to `dist/meta-<opts.metaName>.json` next to, never inside, shipped folders; rejects on errors and exits 1), `cleanDir(dir)`, `copyDir(src, dest)`, `copyFile(src, dest)` and `typecheck(cwd)` (spawns `tsc -p tsconfig.json --noEmit`, inherits stdio). Package `build.mjs` files call these with a `metaName` (`recorder`, `webview`, `showcase`, `relay`, `extension`); the release step reads the metafiles to list bundled third-party packages. They stay under 60 lines.

## Ownership (disjoint)

| Track | Owns (create and edit) |
| --- | --- |
| scaffold + protocol | root files listed above, `scripts/build/`, `scripts/audit/`, `scripts/hooks/`, `.kiro/hooks/`, `.kiro/agents/`, `.kiro/workflows/`, every package's `package.json` dependency fields, `package-lock.json`, `packages/protocol/**` |
| crew-core | `packages/crew-core/**` |
| net | `packages/net-client/**`, `apps/relay/**`, `/.dockerignore` |
| ui | `packages/ui/**`, `apps/showcase/**` |
| extension-host | `apps/extension/**` except the release files below |
| release | `THIRD_PARTY_NOTICES.md`, `README.md`, `scripts/release/**`, `apps/extension/README.md`, `apps/extension/CHANGELOG.md`, `apps/extension/media/icon.svg`, `apps/extension/media/icon.png` |

Inside an owned package a track may change `package.json` `scripts`, `exports`, `main` and `files`, never dependency fields, `name` or `version`. `.kiro/specs/<module>/tasks.md` checkboxes are updated only by the track that owns the module. Protocol is frozen after the scaffold commit; a track that needs a protocol change stops and reports it, and the integration step applies it.

## Worktree flow

After the scaffold commit on `main`: `git worktree add .worktrees/crew-core -b track/crew-core` (same for `net`, `ui`), `npm ci` inside each worktree, work, commit on the track branch. Integration merges `track/crew-core`, `track/net`, `track/ui` into `main` with `git merge --no-ff`; ownership guarantees no textual conflicts. `.worktrees/` is ignored. After merge: `git worktree remove`, confirm with `git worktree list`; if the IDE locks a folder, delete it after an IDE restart.

## Audits (`scripts/audit/`)

`run-audits.mjs` (entry, args `--hook`), `files.mjs` (lists files with `git ls-files -co --exclude-standard`, skips `dist`, `node_modules`, `.worktrees`, `.agents`, `*.png`, `package-lock.json`), and one module per rule under `rules/`:

| Rule id | Scope | Check |
| --- | --- | --- |
| `max-lines` | `.ts .tsx .mjs .cjs .js .css .html` anywhere | line count >= 250 fails |
| `no-bom` | every text file | first bytes `EF BB BF` fail |
| `webview-no-remote` | `packages/ui/src/**` | `https?://`, `wss?://`, `new WebSocket`, `fetch(`, `XMLHttpRequest`, `innerHTML`, `dangerouslySetInnerHTML` fail |
| `showcase-remote-allowlist` | `apps/showcase/src/**` | URLs other than `https://github.com/savhascelik/kiro-live-messenger` and `https://livemessenger.flownie.com` fail; `new WebSocket` allowed only in `apps/showcase/src/lobby/lobbyClient.ts` |
| `net-privacy` | `packages/net-client/src/**`, `apps/relay/src/**` | import of `@kiro-live-messenger/crew-core`, or word-boundary match of `prompt`, `toolName`, `filePath`, `cwd`, `tool_input`, `tool_response` fails |
| `gitignore-kiro` | `.gitignore` | any line matching `^/?\.kiro` fails, except exactly `.kiro/episodes/` |

CLI mode prints `file:line rule message` lines and exits 1 on any violation. `--hook` mode writes `{ at, ok, violations[] }` to `.agents/reports/audit.json` (creates the folder), prints nothing and exits 0, and wraps everything in try/catch.

## Project hooks (`.kiro/hooks/`, scripts in `scripts/hooks/`)

- `project-audit.json`: one v1 entry, trigger `Stop`, `timeout: 15`, command `node scripts/audit/run-audits.mjs --hook`.
- `verify-on-stop.json`: trigger `Stop`, command `node scripts/hooks/verify-on-stop.mjs`. The script reads STDIN (3 s timeout, ignored content), returns at once if `KLM_DEV_HOOKS_OFF=1`, if `.agents/reports/verify.lock` is younger than 10 minutes, or if no file under `packages/*/src`, `packages/*/test`, `apps/*/src`, `apps/*/test` has an mtime newer than `verify.json.at`. Otherwise it writes the lock and spawns `process.execPath scripts/hooks/verify-runner.mjs` detached (`stdio: 'ignore'`, `windowsHide: true`, `.unref()`). The runner executes `npm run typecheck` and `npm test` sequentially (shell `true` on win32), appends their output to `verify.log`, writes `{ at, ok, steps: [{ name, exitCode, ms }] }` to `verify.json`, and deletes the lock in `finally`.

Both hooks print nothing and exit 0. Hooks use relative paths because Kiro runs workspace hook commands in the project root.

## Agents and workflows

`.kiro/agents/` (Markdown with YAML front matter: `name`, `description`, `model` hint, `tools`): `retro-designer` (procedural SVG + Web Audio, owns ui visuals; economical model), `protocol-security-auditor` (reviews relay, net-client, guards and privacy audit; strongest model, read-only tools), `crew-core-engineer` (economical model), `release-packager` (economical model). Each body lists the steering files to obey and its owned directories.

`.kiro/workflows/`: `parallel-tracks` (fan-out of crew-core, net, ui in their worktrees, each a step running implement then `npm run test -w <pkg>`; economical model, medium effort), `integrate-extension` (merge tracks, build the extension host, run `npm run verify`; strong model for the final security review step), `release` (icon, notices, builds, Docker, vsix, clean tree check). Steps get isolated context: the step prompt names the spec folder to read instead of carrying history.

## Error handling

- Build helper: esbuild errors are printed by esbuild and the process exits 1 (fatal for that build). `copyDir` on a missing source exits 1 with `missing build input: <path>` so a wrong build order is obvious.
- Audit CLI: an unreadable file is reported as a `read-error` violation (exit 1). Hook mode swallows every error and still exits 0.
- Verify runner: a non-zero step code is recorded (`ok: false`); the runner continues to the next step and always removes the lock.

## Testing

Audit rules are pure functions `(relPath, text) => Violation[]` with unit tests in `scripts/audit/test/*.test.mjs`, run by the inline `scripts` Vitest project of the root config. Hook scripts get a timing test that spawns them with a temp cwd and asserts no output and exit 0.
