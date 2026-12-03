# B-025: Renderer reload loses in-progress state and allows duplicate downloads

- **Status:** In Review
- **Priority:** Medium
- **Category:** Bug / State reconciliation
- **Branch:** `bugfix/playlist-progress`

## Source

- `src/renderer/state/homeState.tsx:42-47,80-82` — download state is built only from live `download:state` events
- `src/renderer/pages/HomePage.tsx:56-90,92-129` — Download / Download playlist rely on that state
- `src/main/services/download/download-manager.ts:623-634` — `create` rejects only *completed* duplicates
- `src/main/services/download/download-manager.ts:745-751` — playlist entries skip only completed URLs

## Problem

`HomeStateProvider` has no snapshot hydration: it starts with empty `downloadingKeys`,
`activePlaylists`, and playlist entries maps. After a renderer reload (Ctrl+R, crash recovery, or a
new window in the future) while something is active:

- The format button shows an enabled `Download` for a download that is already running.
- The playlist card shows `Download playlist` again.
- `create` accepts the duplicate because it only checks completed records, so a second yt-dlp job is
  started for the same URL/format; playlist re-runs queue duplicate entries.

The downloads list itself is correct (it pulls a snapshot), so Home and Downloads disagree.

## Fix

> Related: B-016 and R-003 (renderer downloads state ownership).

- Seed `HomeStateProvider` from `listDownloads()` (in-progress URLs+formats and playlist ids), using
  the same pending-event merge pattern as `DownloadsStateProvider`.
- Additionally (defense in depth) reject creation when an identical URL+format job is
  queued/inspecting/downloading/processing/paused; reject playlist starts while that playlist has
  active entries, or return the existing run.
- Keep the existing completed-download guard.

## Resolution

- `HomeStateProvider` now hydrates from `listDownloads()` after subscribing to live events, using the
  latest `updatedAt` per id so a stale snapshot cannot override a newer terminal event. Paused jobs
  count as in progress for both format buttons and playlist activity.
- The server now rejects a duplicate video while an identical job is queued/in progress, including
  playlist entries whose concrete format is not resolved yet, and rejects a playlist start while
  that playlist has non-terminal entries.
- Playlist starts also skip entries that are already active as single downloads or in another
  playlist.
- Snapshot records at the same `updatedAt` as a live event are ignored, and snapshot terminal records
  never clear the in-flight playlist guard.

## Acceptance Criteria

- [ ] After a renderer reload with an active download, its format button is disabled as `Downloading`.
- [ ] After a reload during a playlist run, the playlist card shows its live progress and cannot be
      started twice.
- [ ] Direct duplicate `download:create` / `playlist:download` calls are rejected or deduplicated.
- [ ] Tests simulate a reload with a pre-existing active job.
