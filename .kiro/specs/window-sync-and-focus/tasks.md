# Tasks: window sync, local Crew prompts and per-window focus

## Kiro CLI iteration

- [x] 1. Single-step `SignInCard` and `net/signIn`; Online Developers directory in the relay and `OnlineDirectory` in the panel. _Req 1, 2_
- [x] 2. `WindowLeader` so only one window raises alerts or reveals the panel. _Req 6_
- [x] 3. `WindowRegistry` heartbeat files and open-window buddies in `CrewModel`. _Req 4_
- [x] 4. Local inbox, `CrewDispatch` and `CrewChatView` with "Send to Kiro Window" and "Ask Kiro CLI". _Req 7, 9-12_
- [x] 5. Per-window Auto Focus Shield with the 6 s grace and `useAutoChatLock`. _Req 13, 14_
- [x] 6. 11-hit Nudge envelope in `audio/recipes.ts` and `retro-art-audio.md`. _Req 15_

## Kiro IDE audit

- [x] 7. Atomic writes for registry, leader and inbox caps (`fsAtomic.ts`); safe deletion of unparsable window files. _Req 5, 6_
- [x] 8. Inbox tailer remembers existing ids, so capping never replays prompts. _Req 8_
- [x] 9. Directory broadcast scheduler in the relay. _Req 3_
- [x] 10. `kiroCliLocate.ts` and the whoami-gated runner; typed failure replies. _Req 10, 11_
- [x] 11. `kiroChat.ts` with `getCommands` check, `kiroAgent.focusChatInput`, generic fallback and clipboard fallback. _Req 9_
- [x] 12. Tests: `syncRaces.test.ts`, `kiroCli.test.ts`, throttle case in `hub-safety.test.ts`. _AC 1-3_
- [x] 13. Root and extension READMEs match the final behaviour; `npm run verify`, `npm run package`, `verify-vsix` pass. _AC 5_
