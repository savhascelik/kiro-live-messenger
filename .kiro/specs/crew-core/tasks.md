# Crew core: tasks

Owner: crew-core track, worktree `.worktrees/crew-core`, branch `track/crew-core`. Directory: `packages/crew-core/**` only. Read `design.md`, `.kiro/steering/hook-contract.md` and `.kiro/steering/code-rules.md` first. Protocol is frozen; report needed changes instead of editing it.

- [ ] 1. `paths.ts`, `classify.ts`, `tools.ts` with unit tests. _Req 8-10, 20_
- [ ] 2. Recorder
  - [ ] 2.1 `recorder/stdin.ts`, `recorder/testDetect.ts`, `recorder/record.ts` with unit tests. _Req 2, 4, 5, 6_
  - [ ] 2.2 `recorder/main.ts` and `build.mjs` producing `dist/recorder.mjs`. _Req 1, 3, 7_
  - [ ] 2.3 `test/recorder.e2e.test.ts` (temp home, empty output, exit 0, garbage STDIN, missing trigger, OFF env). _AC 1-4_
- [ ] 3. Installer: `install/hookConfig.ts`, `install/installer.ts`, `install/nodeCheck.ts` with tests against a temp home. _Req 11-15, AC 5_
- [ ] 4. Stream: `stream/tail.ts`, `stream/watcher.ts`, `stream/prune.ts` with tests (partial lines, truncation, replay window, missing folder, poll fallback). _Req 16-19, AC 6_
- [ ] 5. Crew model: `model/session.ts`, `model/summary.ts`, `model/buddies.ts`, `model/crewModel.ts` with scenario tests. _Req 20-25, AC 7_
- [ ] 6. `status/statusMachine.ts` with tests (grace period, single `allFinished`, manual modes, replay latch). _Req 26-28, AC 8_
- [ ] 7. `index.ts` barrel; `npm run typecheck`, `npm run test`, `npm run build` for `-w packages/crew-core` pass (output redirected to `.agents/logs/`); every file under 250 lines; `npm run audit` clean. _AC 9_
- [ ] 8. Commit on `track/crew-core` (`feat(crew-core): ...`).
