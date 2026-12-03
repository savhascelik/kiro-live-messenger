# Extension host: tasks

Owner: extension-host step, on `main` after `track/crew-core`, `track/net` and `track/ui` are merged. Directory: `apps/extension/**` except the release-owned files (`README.md`, `CHANGELOG.md`, `media/icon.svg`, `media/icon.png`). Read `design.md`, `.kiro/steering/webview.md`, `.kiro/steering/privacy-security.md` first.

- [ ] 1. Merge the three track branches with `git merge --no-ff`; run `npm ci` and `npm run verify` (logs to `.agents/logs/`). Report any protocol change requests collected from the tracks.
- [ ] 2. Manifest fields, `media/activitybar.svg`, `test/vscode-mock.ts`, `vitest.config.ts` alias. _Req 1, 6, 7_
- [ ] 3. `config.ts`, `log.ts`, `demo.ts` with tests. _Req 6, 14_
- [ ] 4. Panel: `panel/html.ts`, `nonce.ts`, `bridge.ts`, `router.ts`, `provider.ts` with tests. _Req 2-5, AC 1, 2_
- [ ] 5. `setup/setupService.ts`, `setup/nodeRunner.ts` with tests. _Req 8-12, AC 4_
- [ ] 6. `crew/crewService.ts`, `status/statusService.ts` with tests. _Req 13, 15-17, AC 5_
- [ ] 7. `net/secretIdentityStore.ts`, `net/consent.ts`, `net/netService.ts` with tests. _Req 18-23, AC 3_
- [ ] 8. `commands.ts`, `extension.ts` wiring.
- [ ] 9. `build.mjs`; `npm run build` at the root produces the extension bundle. _AC 6_
- [ ] 10. Final security review with the `protocol-security-auditor` agent: CSP, guards on both sides, no crew data in `NetService`, audit clean.
- [ ] 11. `npm run verify` passes; commit (`feat(extension): ...`). _AC 8_
