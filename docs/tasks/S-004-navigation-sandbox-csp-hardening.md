# S-004: Harden navigation, Chromium sandbox, and CSP (ADR-007 follow-up)

- **Status:** In Review
- **Priority:** High
- **Category:** Security hardening
- **Branch:** `chore/electron-shell-hardening`

## Source

- `src/main/index.ts:16-31` — `sandbox: false`, no `will-navigate` handler
- `src/main/index.ts:37-42` — only popups/window-open are denied
- `src/preload/index.ts:5-62` — the full `mediaDownloader` API is exposed to whatever the window loads
- `src/renderer/index.html:6-9` — CSP lacks explicit `object-src`, `base-uri`, and `frame-src` directives
  (`object-src`/`frame-src` fall back to `default-src 'self'`; `base-uri` has no fallback)
- `docs/ADR/007-electron-security.md:26,40` — records both sandbox and navigation guard as remaining work

## Problem

If the renderer is ever navigated to remote content (a link, `window.location`, an injected frame
navigation, or future extension/bridge functionality), that document runs with the app's preload
bridge and can invoke privileged IPC (`download:create`, `settings:update`, file actions, ...).
`setWindowOpenHandler` only covers new windows, not top-level navigation. The Chromium sandbox is
disabled even though ADR-007 states the bundled preload is compatible with it.

The CSP is otherwise strict, but lacks explicit defence-in-depth directives for plugins, base URL
changes, and framing (`base-uri` is the only one with no `default-src` fallback).

## Fix

- Deny `will-navigate` for anything outside the packaged app URL (allow only the dev server in dev).
- Add `will-attach-webview`/frame guards if frames are ever enabled (they are not today).
- Enable `sandbox: true` in `webPreferences` (verify preload uses only allowed APIs; ADR says it does).
- Add `object-src 'none'; base-uri 'none'; frame-src 'none'` to the CSP.
- Consider a `session.setPermissionRequestHandler` that denies unneeded permissions.
- Document the final security posture in ADR-007.

## Resolution

- `sandbox: true` is enabled; the preload now always uses `contextBridge` and relies only on the
  Electron sandbox API (the Node fallback was removed).
- `will-navigate` and `will-redirect` only allow the dev-server origin or files under the packaged
  renderer directory; external HTTP(S) targets open through `shell.openExternal`. Webview attachment
  is denied.
- Web permission requests/checks are denied, and the CSP adds `object-src 'none'`,
  `base-uri 'none'`, and `frame-src 'none'`.
- Added a pure navigation-policy helper with tests; production build passes.

## Acceptance Criteria

- [ ] Top-level navigation to external URLs is blocked; links still open via `shell.openExternal`.
- [ ] The app runs with `sandbox: true` and all renderer/preload flows work.
- [ ] CSP includes the additional directives.
- [ ] ADR-007 reflects the implemented hardening.
- [ ] Manual smoke test of dev and packaged builds.
