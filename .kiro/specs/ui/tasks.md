# UI: tasks

Owner: ui track, worktree `.worktrees/ui`, branch `track/ui`. Directories: `packages/ui/**`, `apps/showcase/**`. Read `design.md`, `.kiro/steering/webview.md`, `.kiro/steering/retro-art-audio.md` and `.kiro/steering/code-rules.md` first. Protocol is frozen. Suggested agent: `retro-designer` for tasks 3 and 4.

- [ ] 1. `port.ts`, `webview/vscodePort.ts` with tests. _Req 1, AC 5_
- [ ] 2. State: `state/types.ts`, `reduceHost.ts`, `reduceUi.ts`, `reducer.ts`, `notices.ts`, `effects.ts` with tests. _Req 5-8, 13, AC 1, 2_
- [ ] 3. SVG: `svg/hash.ts`, `palette.ts`, `StatusOrb.tsx`, `Avatar.tsx`, `KiroGhost.tsx`, `icons.tsx`; styles in `styles/`. _AC 8_
- [ ] 4. Audio: `audio/recipes.ts`, `audio/engine.ts` with fake-context tests. _Req 15, AC 7_
- [ ] 5. Components: chrome, status, crew, net, setup folders; `app/MessengerApp.tsx`, `app/useEffectsRunner.ts`, `ErrorBoundary`; component tests. _Req 2-14, AC 3, 4_
- [ ] 6. Demo: `demo/script.ts`, `demo/engine.ts`, `demo/withDemo.ts` with tests. _Req 16, 17, AC 6_
- [ ] 7. `webview/main.tsx`, `index.ts`, `build.mjs` producing `dist/webview/`. _AC 10_
- [x] 8. Showcase: `lobby/lobbyClient.ts`, `lobby/relayClient.ts`, `lobby/webIdentity.ts`, `host/showcaseHost.ts`, `host/attention.ts`, page components, `index.html`, `favicon.svg`, `showcase.css`, `build.mjs`; tests. _Req 18-20, AC 9, 10_
- [ ] 9. Manual check: build showcase and serve it with a locally built relay if available (`SHOWCASE_DIR=apps/showcase/dist`), otherwise open `dist/index.html` from a static server; output to `.agents/logs/`.
- [ ] 10. `npm run typecheck`, `npm run test`, `npm run build` pass for `-w packages/ui` and `-w apps/showcase`; `npm run audit` clean; commit on `track/ui`. _AC 11_
