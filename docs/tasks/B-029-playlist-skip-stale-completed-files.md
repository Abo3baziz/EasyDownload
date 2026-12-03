# B-029: Playlist skip check relies on stale completed records

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / Playlist
- **Branch:** `bugfix/playlist-progress`

## Source

- `src/main/services/download/download-manager.ts:725-751` — `downloadPlaylist` loads history but never prunes missing files
- `src/main/services/download/download-manager.ts:139-157` — `pruneMissingFiles` runs only from `create()` and `list()`
- `src/main/services/download/download-manager.ts:580-586` — `hasCompletedUrl`

## Problem

Playlist entries are skipped when any completed record with the same normalized URL exists. If the
underlying file was deleted outside the app during the session, the completed record still exists in
memory until `list()`/`create()` prunes it. Re-running the playlist then skips a video that is no
longer on disk, so "re-running a playlist downloads only what is missing" (FR-020) is not true until
the app restarts or the list is refreshed.

## Fix

- Run the missing-file prune (or a targeted async existence check for candidate completed records)
  before computing playlist skips.
- Prefer a small "is completed file still present" cache to avoid a filesystem check per entry.
- Emit removals so the renderer drops pruned records too.

## Resolution

- `downloadPlaylist` runs the missing-file prune before computing skips, so an in-session deleted
  completed file is re-downloaded.
- Pruned records now emit `download:deleted` events and drop their pending media/config state, so the
  renderer also stops showing them.
- Added tests for a completed playlist entry whose file disappeared and for the emitted deletion
  event.

## Acceptance Criteria

- [ ] With a completed playlist entry whose file was deleted at runtime, re-running the playlist
      queues that entry again.
- [ ] Existing files are still skipped.
- [ ] The renderer reflects pruned records.
- [ ] Test covers in-session deletion.
