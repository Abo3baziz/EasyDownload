# B-019: Changing the download directory breaks file actions for existing downloads

- **Status:** In Review
- **Priority:** High
- **Category:** Bug / Filesystem
- **Branch:** `bugfix/download-root-trust`

## Source

- `src/main/ipc/path-guard.ts:13-21` — containment is checked against the *current* `settings.downloadDirectory`
- `src/main/ipc/index.ts:78-100` — `file:open`, `file:open-location`, and `conversion:start` all use that guard
- `src/main/services/settings/settings-manager.ts:72-80` — saving a new directory replaces the only trusted root
- `src/main/services/download/download-manager.ts:635-644` — each record persists the directory it was downloaded to

## Problem

Persisted downloads keep the directory they were created in, but every renderer-initiated file
action is validated against the single current setting. If the user changes the download folder in
Settings, existing completed downloads point at paths that are no longer "allowed":

- `Open file` and `Open File Location` fail with `FilesystemError` / "Access to the requested path is not allowed."
- Conversion of existing downloads fails at `conversion:start`.
- Opening converted audio (produced next to the old source) fails the same way.

The files still exist; only the containment check rejects them. This is a common, user-visible
regression after an otherwise supported settings change.

## Fix

> Related: B-001 (containment) and S-003 (trusted root).

- Validate file paths against a main-owned set of allowed roots: the current download directory
  **plus** the recorded `directory`/`destination` roots of existing downloads and conversions.
- Canonicalize (resolve/realpath) both sides before comparison; keep rejecting paths outside every
  known root.
- Do not derive the allowlist from renderer input.

## Resolution

Implemented with S-003 in `bugfix/download-root-trust`:

- The path guard accepts the current download directory plus directories recorded by the download
  and conversion managers (old download folders and conversion outputs).
- Paths are canonicalized component-by-component (including symlinks, `..`, and forward-slash
  variants), so relative paths and symlink escapes outside a trusted root are rejected. The guard
  returns the canonical path used by the caller.
- The guard is used by download creation, playlist downloads, file open/location, and conversion
  start; write channels only accept the current download directory.
- Conversion roots are derived from regular input/output files, never from arbitrary directory
  records. Download roots are exposed only for completed destinations that still exist inside their
  recorded directory.
- Absolute missing directories remain usable for later downloads when their nearest existing
  ancestor is a directory; relative paths, paths under files, or completely absent volumes fall back
  to the default. Windows alias components (`link.`, `link `) are rejected anywhere in the path,
  including after a non-existent component and `..`.

## Acceptance Criteria

- [ ] After changing the download directory, open/open-location/convert still work for downloads
      created in the previous directory.
- [ ] Converted audio from a previous directory can still be opened.
- [ ] Paths outside all known roots are still rejected (extends B-001 coverage).
- [ ] Unit tests cover old-directory access plus traversal/outside-path rejection.
