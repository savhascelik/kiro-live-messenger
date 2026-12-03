# Net: tasks

Owner: net track, worktree `.worktrees/net`, branch `track/net`. Directories: `packages/net-client/**`, `apps/relay/**`, `/.dockerignore`. Read `design.md`, `.kiro/steering/privacy-security.md` and `.kiro/steering/code-rules.md` first. Protocol is frozen.

- [ ] 1. net-client basics: `url.ts`, `backoff.ts`, `identity.ts`, `outbound.ts`, `socket.ts` with unit tests. _Req 19, 20, 23_
- [ ] 2. `client.ts` (`RelayClient` state machine, heartbeat, reconnect, fatal hello errors) with fake-socket tests; `index.ts`. _Req 21, 22, 24, 25_
- [ ] 3. Relay base: `config.ts`, `log.ts`, `http/headers.ts`, `http/static.ts`, `http/server.ts` with tests. _Req 1, 2, 18_
- [ ] 4. Relay store: `store/types.ts`, `store/memoryStore.ts`, `store/fileStore.ts` with tests. _Req 17, AC 8_
- [ ] 5. Relay transport: `ws/upgrade.ts`, `ws/connection.ts`, `auth.ts`. _Req 3, 4, 5, 6, 7_
- [x] 6. Hub: `hub/hub.ts`, `hub/presence.ts`, `hub/direct.ts`, `hub/nudge.ts`, `hub/contacts.ts` with fake-connection tests (the lobby module was removed). _Req 8-16_
- [ ] 7. `relay.ts` (`startRelay`) and `main.ts`; `build.mjs` producing `dist/server.cjs`.
- [ ] 8. E2E tests in `apps/relay/test/e2e/` covering AC 1-7.
- [ ] 9. `Dockerfile`, `/.dockerignore`, `apps/relay/README.md` (deploy notes). Run `npm run docker:build` with output redirected to `.agents/logs/docker.log`; if Docker cannot build, validate the Dockerfile with `docker build --check` and note it. _AC 9_
- [ ] 10. `npm run typecheck`, `npm run test`, `npm run build` for both packages pass; `npm run audit` clean; commit on `track/net`. _AC 10_
