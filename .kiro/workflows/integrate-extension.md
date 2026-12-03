---
name: integrate-extension
description: Merge the three track branches, build the extension host and run the full verification with a final security review.
model: strongest for the review step, economical for the rest
effort: medium
---
# Integrate extension

## Steps
1. **Merge.** From `main`, run `git merge --no-ff` for `feat/crew-core`, `feat/net` and `feat/ui`. Ownership is disjoint, so conflicts mean a track broke a rule: stop and report the file.
2. **Install.** `npm ci`, output redirected to `.agents/logs/`.
3. **Extension host.** Implement `.kiro/specs/extension-host/tasks.md` (agent: economical model).
4. **Verify.** `npm run verify` (typecheck, test, audit, build). Fix failures at their source.
5. **Security review.** Agent `protocol-security-auditor` walks its checklist over the merged tree and reports. Findings that change visible behavior go to the user first.
6. **Clean up.** `git worktree remove` for each worktree, confirm with `git worktree list`.