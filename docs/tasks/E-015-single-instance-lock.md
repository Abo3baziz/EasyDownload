# E-015: Enforce a single application instance

- **Status:** In Review
- **Priority:** Medium
- **Category:** Enhancement / Lifecycle
- **Branch:** `chore/electron-shell-hardening`

## Source

- `src/main/index.ts:76-105` — no `app.requestSingleInstanceLock()`; each launch creates a full app
- `src/main/services/index.ts:93-122` — every instance opens the same `settings.json`, `history.json`,
  `inspection-history.json`, and `conversions.json` under the same user-data directory
- `src/main/services/history/json-store.ts:36-42` — writes are atomic but last-writer-wins per instance

## Problem

Launching EasyDownload twice starts two independent main processes with separate in-memory state but
the same user-data files:

- Concurrent JSON saves can overwrite each other's history/settings additions.
- Both instances can download the same video (duplicate detection is per process).
- Two sets of yt-dlp/FFmpeg processes run against the same download folders.
- The user sees two windows with diverging state.

## Fix

- Call `app.requestSingleInstanceLock()` early; quit the second instance if it fails.
- Handle `second-instance` by restoring/focusing the existing window (and forwarding any future
  deep-link/extension arguments).
- Add a clear log line when a second instance is rejected.
- Consider a file lock in the user-data directory as defense in depth.

## Resolution

- `app.requestSingleInstanceLock()` is acquired before startup; a second launch quits before creating
  services or windows.
- `second-instance` restores/focuses the existing window. The window reference is cleared on close so
  macOS activation can recreate it.
- This prevents concurrent writers to `settings.json`, history, inspection history, and conversions.

## Acceptance Criteria

- [ ] Launching the app while it is running focuses the existing window and exits the new process.
- [ ] Only one main process writes user-data stores.
- [ ] Normal startup/quit behaviour is unchanged.
- [ ] Manual test on Windows (and macOS/Linux where available).
