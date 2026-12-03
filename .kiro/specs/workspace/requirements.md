# Workspace scaffold: requirements

## Summary

The repository is an npm 11 workspaces monorepo that lets the crew-core, net and ui tracks be built at the same time in separate git worktrees and merged without conflicts. The scaffold step creates the root configuration, every package skeleton with its final dependency list, the lockfile, the shared build helper, the repository audits, and the tracked `.kiro/` infrastructure (hooks, agents, workflows). The protocol package is built in the same step (see `.kiro/specs/protocol/`).

## Functional requirements (EARS)

1. THE repository SHALL use npm workspaces with the members `packages/protocol`, `packages/crew-core`, `packages/net-client`, `packages/ui`, `apps/relay`, `apps/showcase`, `apps/extension`, and SHALL NOT require pnpm or yarn.
2. THE scaffold SHALL declare every runtime and development dependency of every package, at the exact versions in `.kiro/steering/tech-stack.md`, before any track starts, and SHALL commit the resulting `package-lock.json`.
3. THE scaffold SHALL give every package the scripts `build`, `typecheck` and `test` with the commands fixed in the design, and the root SHALL expose `build`, `typecheck`, `test`, `audit`, `verify`, `docker:build` and `package`.
4. WHEN `npm run build` runs at the root, THE build SHALL run the packages in the order protocol, crew-core, net-client, ui, showcase, relay, extension.
5. WHEN `npm test` runs at the root, THE test runner SHALL run every package's tests as Vitest projects.
6. WHEN `npm run audit` runs, THE audit SHALL fail with a non-zero exit code and a list of `file:line rule message` entries if any source file has 250 or more lines, any text file starts with a UTF-8 BOM, webview source contains a remote URL or a WebSocket, network source imports crew-core or uses a forbidden private-data identifier, or `.gitignore` contains a `.kiro` entry.
7. WHEN a Kiro chat session in this workspace stops, THE project audit hook SHALL run the audit in hook mode, write the report to `.agents/reports/audit.json`, print nothing and exit 0.
8. WHEN a Kiro chat session in this workspace stops and source files changed since the last verification, THE verify hook SHALL start a detached typecheck plus test run whose output goes to `.agents/reports/verify.log` and `.agents/reports/verify.json`, and SHALL return within 250 ms without output and with exit code 0.
9. IF a verification run is already in progress (lock younger than 10 minutes), THEN THE verify hook SHALL start nothing.
10. THE repository SHALL track `.kiro/steering/`, `.kiro/specs/`, `.kiro/hooks/`, `.kiro/agents/` and `.kiro/workflows/`, and SHALL never list `.kiro` in `.gitignore`.
11. THE scaffold SHALL provide custom agent profiles for at least a retro SVG/audio designer, a protocol security auditor, a crew-core engineer and a release packager, and workflow definitions for the parallel track build, the integration step and the release step, with economical models for routine coding and test steps.
12. THE repository SHALL contain an MIT `LICENSE` and an initial `THIRD_PARTY_NOTICES.md`, and SHALL contain no third-party AI SDK.
13. WHERE a track works in a worktree, THE track SHALL modify only the directories it owns according to the ownership table in the design.

## Non-functional requirements

- Root config files and scripts stay under 250 lines each and are UTF-8 without BOM.
- `npm ci` on a clean clone on Windows 11 with Node 24 succeeds without pnpm and without network access beyond the npm registry.
- Hook scripts follow `.kiro/steering/hook-contract.md`.

## Acceptance criteria

1. `npm ci` then `npm run typecheck`, `npm test` and `npm run build` succeed on the scaffold commit (track packages contain only stubs that pass).
2. `npm ls --workspaces --depth=0` lists all seven workspace packages with version `1.0.0`.
3. A file with 250 lines placed in `packages/ui/src/` makes `npm run audit` exit 1 naming that file; removing it makes the audit exit 0.
4. A string `https://example.com` in `packages/ui/src/x.ts` and the word `toolName` in `packages/net-client/src/x.ts` each make `npm run audit` exit 1.
5. Piping `{"session_id":"sess_x","hook_event_name":"Stop","cwd":"."}` into each `scripts/hooks/*.mjs` entry script prints nothing, exits 0 and returns in under 250 ms (measured with `Measure-Command`).
6. `git check-ignore .kiro/steering/product.md` reports nothing, and `.agents/` and `.worktrees/` are ignored.
7. `.kiro/agents/` holds at least four agent profiles and `.kiro/workflows/` at least three workflow definitions.
8. No file in the repository mentions external guides, scratch folders or other extension projects.

## Out of scope

- CI services (GitHub Actions), lint tooling (ESLint, Prettier), changesets, publishing to a marketplace.
