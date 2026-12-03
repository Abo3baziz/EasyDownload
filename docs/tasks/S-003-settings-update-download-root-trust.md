# S-003: Settings update lets the renderer redefine the trusted download root

- **Status:** In Review
- **Priority:** High
- **Category:** Security / IPC boundary
- **Branch:** `bugfix/download-root-trust`

## Source

- `src/shared/schemas/index.ts:37-43` — `downloadDirectory` is only `z.string().min(1)`
- `src/main/ipc/index.ts:91-93` — `settings:update` accepts the full settings object from the renderer
- `src/main/services/settings/settings-manager.ts:72-80` — persists it without filesystem validation
- `src/main/ipc/path-guard.ts:13-21` — every file/download/conversion check uses that stored value as the root
- `src/main/ipc/index.ts:30-37,78-100` — `download:create`, `playlist:download`, `file:open`,
  `file:open-location`, and `conversion:start` then trust it

## Problem

The renderer is treated as untrusted (ADR-007), but it can change the root of the path guard with one
`settings:update` call. For example, a compromised renderer can:

1. Save `downloadDirectory: "C:\\"` (or any existing directory).
2. Call `file:open` with any path under it, or start a download writing anywhere under it.

The containment added for B-001 is therefore only as strong as the renderer-controlled setting.
Relative and non-existent paths are also accepted, and the settings UI's native-directory-dialog
constraint is not enforced at the IPC boundary.

## Fix

> Related: B-001 (IPC path validation) — that fix is undermined while the renderer controls the root.

- Do not accept `downloadDirectory` from the general `settings:update` payload.
- Add a dedicated channel bound to the native directory dialog: either update the setting inside the
  dialog handler, or return a short-lived token/nonce the renderer must present.
- Validate the path server-side: absolute, existing, directory (not file), canonicalized via
  `realpath`; keep a main-owned allowlist of roots the user has actually selected.
- Keep the path guard consumed by file/download/conversion actions; never let renderer input define
  the trusted root directly.

## Resolution

Implemented in `bugfix/download-root-trust`:

- `settings:update` now accepts only `notificationsEnabled` and `concurrencyLimit`; the download
  directory is not renderer-writable.
- A dedicated `settings:select-download-directory` channel opens the native dialog, canonicalizes the
  chosen path with `realpath`, verifies it is a directory, and saves it in the main process.
- The Settings page updates its directory only from that channel's response.
- The path guard trusts the current setting plus main-owned historical roots; it canonicalizes paths
  component-by-component (including symlinks and forward-slash variants), rejects relative paths and
  symlink escapes, and returns the canonical path used by handlers.
- Write channels validate only against the current download directory; historical roots are used only
  for read/action paths (open, location, conversion input).
- Conversion inputs must be regular files; conversion records no longer promote a directory (or a
  parent via `dirname`) into the trusted roots.
- Settings mutations are serialized, persisted directories are re-validated on load, and
  relative/invalid/non-directory persistent roots fall back to the default while absolute missing
  directories are preserved (the guard handles them lexically).
- Windows path components ending in `.` or space (Win32 aliases for symlinks) are rejected before
  resolution, and canonicalization no longer swallows non-missing filesystem errors.
- Historical download roots are only exposed for completed destinations that still exist and are
  inside their recorded directory; conversion roots require verified regular input/output files.
- Windows dot/space aliases are rejected across the whole path (including a non-existent tail), so
  `missing/../link.` cannot reach a junction target.
- Accepted residual: legacy profile data written before this fix is shape-validated, not
  provenance-validated. A pre-upgrade `downloadDirectory` (or record) that already points at a real
  directory remains trusted. Resetting settings/history, or a future one-time migration, is required
  to close that historical case.

## Acceptance Criteria

- [ ] A forged `settings:update` cannot change the download root.
- [ ] The user can still change it through the native dialog flow.
- [ ] Relative/non-directory paths are rejected with a clear error.
- [ ] Tests cover forged settings, traversal, and the valid dialog flow.
