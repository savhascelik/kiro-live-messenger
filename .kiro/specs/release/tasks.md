# Release 1.0.0: tasks

Owner: release step on `main`. Files: `THIRD_PARTY_NOTICES.md`, `README.md`, `scripts/release/**`, `apps/extension/README.md`, `apps/extension/CHANGELOG.md`, `apps/extension/media/icon.svg`, `apps/extension/media/icon.png`. Read `design.md` first. Suggested agent: `release-packager`; `retro-designer` for the icon.

- [ ] 1. `apps/extension/media/icon.svg` and `scripts/release/render-icon.mjs`; render and commit `icon.png`. _Req 1, AC 1_
- [ ] 2. `scripts/release/build-prod.mjs`; run it (log to `.agents/logs/build-prod.log`). _Req 4_
- [ ] 3. `scripts/release/notices.mjs`; generate `THIRD_PARTY_NOTICES.md`. _Req 2, 3, AC 2_
- [ ] 4. `manifest.mjs`, `stage-vsix.mjs`, `zip-read.mjs`, `verify-vsix.mjs`, `package-vsix.mjs` with tests for `manifest` and `zip-read`. _Req 5-8_
- [ ] 5. READMEs and changelog. _NFR_
- [ ] 6. `npm run package`; `node scripts/release/verify-vsix.mjs`. _AC 3, 4_
- [ ] 7. `scripts/release/docker-smoke.mjs`; run it (log to `.agents/logs/docker.log`). _Req 9, AC 5_
- [ ] 8. `npm run verify`; forbidden-reference grep from the shell; fix findings. _Req 10_
- [ ] 9. Commit (`build(release): ...`, `docs: ...`); `git status --porcelain` is empty. _AC 6_
