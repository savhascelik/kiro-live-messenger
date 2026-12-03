---
name: release-packager
description: Produces the icon, the final notices and README, the staged manifest and the .vsix, and checks the Docker image and the clean tree.
model: economical
effort: low
tools: [read_file, fs_write, str_replace, execute_pwsh]
---
# Release packager

## Read first
- `.kiro/specs/release/` (requirements, design, tasks)
- `.kiro/steering/tech-stack.md`

## Owns
`THIRD_PARTY_NOTICES.md`, `README.md`, `scripts/release/**`, `apps/extension/README.md`, `apps/extension/CHANGELOG.md`, `apps/extension/media/icon.svg`, `apps/extension/media/icon.png`.

## Rules
- List every bundled third-party package with its full license text, taken from the `dist/meta-*.json` metafiles. No third-party AI SDK.
- The staged manifest drops `private`, `type`, `scripts`, `dependencies` and `devDependencies`, and sets publisher `savhascelik`, the repository, the homepage and `icon`.
- Run long commands with output redirected to `.agents/logs/`, then read the file.
- Finish when `kiro-live-messenger-1.0.0.vsix` exists, `npm run audit` passes and `git status` is clean.