# Tasks: private contacts, demo isolation and alerts

- [x] 1. Protocol: remove lobby and guest types, add `ui/openContact`, `links.ts` with `has_link`, tighter contact request limits, `CooldownMap.active`; update guards and tests. _Req 2, 8, 11_
- [x] 2. Relay: delete the lobby, contacts-only presence, DM and Nudge rules, request dedupe, decline cooldown and rate limit; unit, safety and e2e tests. _Req 2-7, 9, 13_
- [x] 3. Net client: drop lobby calls; outbound guard refuses links. _Req 11_
- [x] 4. Extension: deferred `init`, auto demo only when the hook is missing, `NetAlerts` for IDE notifications and Nudge reveal; tests. _Req 14, 18, 21, 22_
- [x] 5. UI: two tabs, clickable alerts for messages, requests and contacts coming online, badge, request highlight, crew-only demo with a clean exit, Demo / Live switch on both surfaces; tests. _Req 1, 12, 15-17, 19, 20_
- [x] 6. Showcase: WebCrypto identity, browser relay client, live host, background tab attention, page copy; tests. _Req 8, 10, 17, 23_
- [x] 7. Steering, specs and READMEs updated; `npm run verify`, `npm run package` and `verify-vsix` pass.
