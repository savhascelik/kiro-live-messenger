# Release 1.0.0: requirements

## Summary

The release step turns the integrated repository into deliverables: the store icon (SVG source plus a 128x128 PNG), complete `THIRD_PARTY_NOTICES.md`, READMEs and changelog, production builds of extension, webview, showcase and relay, the relay Docker image, and `kiro-live-messenger-1.0.0.vsix` built from a staged shipping manifest. It finishes with a clean git working tree.

## Functional requirements (EARS)

1. THE release SHALL provide `apps/extension/media/icon.svg` (our own procedural art) and `apps/extension/media/icon.png` rendered from it at exactly 128x128 with `@resvg/resvg-js`.
2. THE release SHALL generate `THIRD_PARTY_NOTICES.md` from the esbuild metafiles of all shipped bundles, listing every bundled third-party package with name, version, license id and full license text.
3. IF a bundled package has a license outside MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0 or 0BSD, or has no license text, THEN THE notices script SHALL fail with the package name.
4. THE release SHALL run production builds (`NODE_ENV=production`, minified, no source maps) of every package through `scripts/release/build-prod.mjs`.
5. THE staging script SHALL write `apps/extension/dist/vsix-stage/` containing only `package.json` (shipping manifest), `dist/extension.cjs`, `dist/recorder.mjs`, `dist/webview/webview.js`, `dist/webview/webview.css`, `media/icon.png`, `media/activitybar.svg`, `README.md`, `CHANGELOG.md`, `LICENSE` and `THIRD_PARTY_NOTICES.md`.
6. THE shipping manifest SHALL have `name: "kiro-live-messenger"`, `displayName: "Kiro Live Messenger"`, `version: "1.0.0"`, `publisher: "savhascelik"`, `license: "MIT"`, `icon: "media/icon.png"`, `repository: { type: "git", url: "https://github.com/savhascelik/kiro-live-messenger.git" }`, `homepage: "https://livemessenger.flownie.com"`, `bugs.url`, `engines`, `main`, `activationEvents`, `contributes`, `capabilities`, `categories`, `keywords` and `galleryBanner`, and SHALL NOT contain `private`, `type`, `scripts`, `dependencies` or `devDependencies`.
7. WHEN `npm run package` runs, THE release SHALL stage and call `createVSIX` from `@vscode/vsce` with `cwd` set to the stage and `dependencies: false`, writing `kiro-live-messenger-1.0.0.vsix` at the repository root.
8. THE verify script SHALL open the vsix, list its entries, and check the manifest fields of requirement 6, the presence of the icon and the absence of `node_modules`, `.map` and `src/` entries.
9. THE release SHALL build the relay image with `npm run docker:build`, start it, check `GET /healthz` and `GET /`, then stop and remove the container; IF the Docker daemon is unavailable, THEN THE release SHALL validate with `docker build --check` and record that.
10. THE release SHALL finish with `npm run verify` passing, no source file at 250 lines or more, no repository file referring to external guides, scratch folders or other extension projects, and `git status` clean after meaningful commits.

## Non-functional requirements

- Release scripts are Node ESM files under 250 lines each and print short progress lines.
- READMEs use absolute links only (vsce rejects relative links without a repository and absolute links stay valid on every store) and describe the product as "inspired by mid-2000s desktop messengers" without Microsoft trademarks.

## Acceptance criteria

1. `icon.png` is 128x128 (checked by reading the PNG IHDR in the verify script).
2. `THIRD_PARTY_NOTICES.md` lists at least `react`, `react-dom`, `scheduler` and `ws` with their MIT texts.
3. `node scripts/release/verify-vsix.mjs` exits 0 for the produced vsix.
4. `kiro-live-messenger-1.0.0.vsix` exists at the repository root and is ignored by git.
5. The Docker image builds and answers `/healthz` with 200 (or `docker build --check` passes with a recorded reason).
6. `npm run verify` passes and `git status --porcelain` prints nothing.

## Out of scope

- Publishing to Open VSX or the VS Code Marketplace, pushing the Docker image, DNS/TLS setup for livemessenger.flownie.com.
