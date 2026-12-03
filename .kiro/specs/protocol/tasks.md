# Protocol package: tasks

Owner: scaffold step. Directory: `packages/protocol/**`. Read `design.md` first.

- [ ] 1. `limits.ts`, `stream.ts`, `crew.ts`, `status.ts`, `relay.ts`, `webview.ts` with the exact types and constants from the design. _Req 1, 2, 10_
- [ ] 2. `guards/kit.ts` and `guards/shared.ts`. _Req 3, 4_
- [ ] 3. `guards/hostToWebview.ts` and `guards/webviewToHost.ts`. _Req 3_
- [ ] 4. `guards/clientFrame.ts` and `guards/serverFrame.ts` with the 4096-byte cap. _Req 4_
- [ ] 5. `redact.ts` and `sanitize.ts`. _Req 5, 6, 7, 8_
- [ ] 6. `rate.ts`. _Req 9_
- [ ] 7. `mapping.ts` (`serverFrameToWebview`) with a table-driven test, then the `index.ts` barrel; `package.json` gets `"sideEffects": false`. _Req 11_
- [ ] 8. Tests: stream, webview guards, relay guards, sanitize, redact, rate, purity. _AC 1-8_
- [ ] 9. `npm run typecheck -w packages/protocol` and `npm run test -w packages/protocol` pass; every file under 250 lines. _AC 9_
