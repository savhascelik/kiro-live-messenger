---
inclusion: always
---

# Code rules

## Size and shape

- Every source file (`.ts`, `.tsx`, `.mjs`, `.cjs`, `.js`, `.css`, `.html`, including tests and build scripts) stays under 250 lines. Split into focused modules before a file reaches 200 lines. `npm run audit` fails at 250.
- One concern per module. Pure logic takes its dependencies (clock, fs, timers, sockets, home dir) as parameters so it can be unit tested without mocks of globals.
- TypeScript `strict` and `noUncheckedIndexedAccess`. No `any` in exported signatures; parse unknown input with type guards.
- Helpers that can fail return `null` or a result object (`{ ok: true, value } | { ok: false, reason }`); throwing is reserved for programmer errors.

## Ownership

Work only inside the directories your track owns (see `.kiro/specs/workspace/design.md`). Never edit another track's files, the root config or `package-lock.json`. Import other packages only through their package name (`@kiro-live-messenger/protocol`), never by relative path across packages.

## Tests

- Vitest, files in `<package>/test/**/*.test.ts(x)`.
- Tests never touch the real `~/.kiro` or real user settings. Create a temp home with `fs.mkdtempSync(path.join(os.tmpdir(), 'klm-'))`, pass it explicitly, and `vi.spyOn(os, 'homedir')` where code calls `os.homedir()`. Spawned processes get `HOME` and `USERPROFILE` set to the temp home.
- Fake timers or an injected clock for anything time based. No test sleeps longer than 200 ms.
- Network tests bind to `127.0.0.1` port `0`. No test reaches the internet.

## Windows rules

- `fs.watch` crashes on 8.3 short paths (`C:\Users\ABCDEF~1\...`, often returned by `os.tmpdir()`). Pass every watched path through `fs.realpathSync.native` first.
- Write text files as UTF-8 without BOM. In PowerShell use `[IO.File]::WriteAllText(path, text, (New-Object System.Text.UTF8Encoding $false))`; read with `Get-Content -Encoding UTF8`.
- Run long processes (`npm test`, `npm run build`, `docker build`) with output redirected to a file, for example `npm test *> .agents/logs/test.log`, then read the file. Write a small script file instead of one-liners with nested escaped quotes.
- Use `path.join`/`path.resolve`; hook commands use forward slashes and quoted paths.

## Commits

Conventional style (`feat(crew-core): ...`). Never commit generated output (`dist/`, `*.vsix`). Never add `.kiro` to `.gitignore`.
