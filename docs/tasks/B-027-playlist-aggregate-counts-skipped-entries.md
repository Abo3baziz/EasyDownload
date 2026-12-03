# B-027: Playlist aggregate counts include skipped entries and stale run totals

- **Status:** In Review
- **Priority:** Medium
- **Category:** Bug / Playlist UI
- **Branch:** `bugfix/playlist-progress`

## Source

- `src/main/services/download/download-manager.ts:742-785` — `playlistCount` is set to `entries.length`; skipped entries create no jobs
- `src/renderer/pages/HomePage.tsx:297-305` — `completed / playlistCount`
- `src/renderer/pages/DownloadsPage.tsx:302-320` — `playlistProgressById` takes the total from the first encountered record
- `src/renderer/pages/DownloadsPage.tsx:389-395` — same total used for the group header/progress

## Problem

Skipped entries (already downloaded or duplicated within the playlist) are counted in the total but
never become jobs. When such a run finishes, the aggregates are permanently wrong:

- "8 of 10 videos · 80%" even though every queued entry completed.
- The Home card and Downloads group never reach 100%.

A second issue appears when a playlist is re-run after videos were added/removed: records from both
runs share the same `playlistId` but different `playlistCount` values. `playlistProgressById` keeps
whichever count it encounters first, so the displayed total can belong to an older run while the
completed count spans both runs.

Ordering is also inconsistent: entries are sorted by creation time inside a day group, so playlist
entries can appear in reverse/inconsistent playlist order.

## Fix

> Related: F-001 (playlist downloads).

- Define the aggregate total from jobs actually created for the run, and show skipped entries as a
  separate "N skipped" indicator (or count them as completed).
- Introduce a per-run identifier (or store the run's created/skipped counts on each record) so
  re-runs are not mixed.
- Sort playlist entries by `playlistIndex` for stable display.

## Resolution

- Playlist jobs now carry `playlistRunId` and `playlistSkipped` (flat, backward-compatible fields).
- The Home card and Downloads group compute totals from the latest run, count skipped entries as
  completed, and show "N skipped".
- Day/section groups choose the aggregate for the run represented by their own entries, so an older
  day group no longer shows the newest run's counters.
- Playlist entries are sorted by `playlistIndex` for stable display.
- Entries skipped because they are already active elsewhere are tracked separately
  (`skippedActive`), excluded from the run total, and reported as "already in progress" instead of
  being counted as completed.
- Backfill/retry config reconstruction preserves the run id and skip count.
- Added renderer tests for skipped entries, mixed runs, and per-day group aggregates.

## Acceptance Criteria

- [ ] A playlist run with skipped entries reaches `X of X · 100%` and shows the skipped count.
- [ ] Re-running a playlist with a different size shows a consistent total for the new run.
- [ ] Entries display in playlist order.
- [ ] Renderer tests cover skipped entries and two runs of the same playlist.
