# Workspace scaffold: tasks

Owner: scaffold step. Read `design.md` in this folder and all of `.kiro/steering/` first.

- [ ] 1. Root configuration
  - [ ] 1.1 Write root `package.json`, `tsconfig.base.json`, `vitest.config.ts` (with the inline `scripts` project), `.npmrc`, `.editorconfig`, `.gitattributes`; add `.data/` to `.gitignore`. _Req 1, 3, 4, 5, 10_
  - [ ] 1.2 Write `scripts/build/esbuild-common.mjs` (`bundle`, `cleanDir`, `copyDir`, `copyFile`, `typecheck`). _Req 3_
- [ ] 2. Package skeletons
  - [ ] 2.1 Create the seven package folders with `package.json` (final dependency fields from the design table), `tsconfig.json`, `vitest.config.ts`, `build.mjs`, `src/index.ts`, `test/smoke.test.ts`. _Req 1, 2, 3_
  - [ ] 2.2 Run `npm install` once (output redirected to `.agents/logs/install.log`), confirm `npm ls --workspaces --depth=0`, commit `package-lock.json`. _Req 2, AC 2_
- [ ] 3. Protocol package: implement `.kiro/specs/protocol/tasks.md` in full.
- [ ] 4. Audits
  - [ ] 4.1 `scripts/audit/files.mjs`, `run-audits.mjs` and the six rule modules. _Req 6_
  - [ ] 4.2 Unit tests `scripts/audit/test/*.test.mjs` for every rule (one passing and one failing sample each). _AC 3, 4_
- [ ] 5. Project hooks
  - [ ] 5.1 `.kiro/hooks/project-audit.json` and `--hook` mode of the audit. _Req 7_
  - [ ] 5.2 `.kiro/hooks/verify-on-stop.json`, `scripts/hooks/verify-on-stop.mjs`, `scripts/hooks/verify-runner.mjs` with lock and change detection. _Req 8, 9_
  - [ ] 5.3 Test: spawn both hook entries with a Stop payload, assert empty stdout/stderr, exit 0, under 250 ms. _AC 5_
- [ ] 6. Agents and workflows: four profiles in `.kiro/agents/`, three definitions in `.kiro/workflows/`. _Req 11, AC 7_
- [ ] 7. Licensing: keep MIT `LICENSE`; write initial `THIRD_PARTY_NOTICES.md`; `README.md` stub. _Req 12_
- [ ] 8. Verify and commit
  - [ ] 8.1 `npm run typecheck`, `npm test`, `npm run audit`, `npm run build` all pass (logs redirected to `.agents/logs/`). _AC 1_
  - [ ] 8.2 Commit steering, specs and scaffold in meaningful commits (for example `docs(kiro): steering and specs`, `chore: npm workspaces scaffold`, `feat(protocol): shared protocol package`, `chore(kiro): project hooks, agents and workflows`). _AC 6, 8_
