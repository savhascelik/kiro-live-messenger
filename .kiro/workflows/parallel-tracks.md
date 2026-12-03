---
name: parallel-tracks
description: Fan out the crew-core, net and ui tracks, each in its own git worktree and its own isolated context.
model: economical
effort: medium
---
# Parallel tracks

Run the three steps at the same time. Each step starts with a fresh context: it reads the spec folder named below and the steering files, never a chat history.

## Preconditions
- The scaffold commit is on `main` and `package-lock.json` is committed.
- Worktrees exist at `.worktrees/crew-core`, `.worktrees/net` and `.worktrees/ui`. Each track runs `npm ci` itself.

## Steps
| Step | Worktree | Agent | Reads | Done when |
| --- | --- | --- | --- | --- |
| crew-core | `.worktrees/crew-core` | `crew-core-engineer` | `.kiro/specs/crew-core/` | `npm run test -w packages/crew-core` and `npm run build -w packages/crew-core` pass |
| net | `.worktrees/net` | `protocol-security-auditor` reviews after coding | `.kiro/specs/net/` | `npm run test -w packages/net-client`, `npm run test -w apps/relay` and `npm run build -w apps/relay` pass |
| ui | `.worktrees/ui` | `retro-designer` | `.kiro/specs/ui/` | `npm run test -w packages/ui`, `npm run test -w apps/showcase` and both builds pass |

## Rules for every step
- Edit only the owned directories (`.kiro/specs/workspace/design.md`, section Ownership). Never change dependency fields, `name`, `version` or `package-lock.json`.
- Protocol is frozen. A needed change is reported, not applied.
- Commit on the track branch with a conventional message that records the checks run.
- Do not merge, push or switch branches.