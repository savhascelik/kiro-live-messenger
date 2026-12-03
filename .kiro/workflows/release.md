---
name: release
description: Build the icon, notices, production bundles, Docker image and the vsix, then check the tree is clean.
model: economical
effort: low
---
# Release

Agent for every step: `release-packager`. Read `.kiro/specs/release/` first.

## Steps
1. **Icon.** Draw `apps/extension/media/icon.svg`, render `icon.png` at 128x128 with resvg.
2. **Production builds.** `NODE_ENV=production npm run build`, output redirected to `.agents/logs/build.log`.
3. **Notices.** Read every `dist/meta-*.json`, list the bundled third-party packages and write `THIRD_PARTY_NOTICES.md` with full license texts. Fail if a license is not MIT, ISC, BSD or Apache-2.0.
4. **Docker.** `npm run docker:build`; if Docker is unavailable, validate the Dockerfile by reading it and say so.
5. **vsix.** `npm run package` produces `kiro-live-messenger-1.0.0.vsix` from the staged folder.
6. **Final checks.** `npm run verify`, the repository-wide privacy grep, no file of 250 lines or more, `git status` clean.