# B-020: Playlist run with no new entries leaves the Home card permanently active

- **Status:** In Review
- **Priority:** Medium
- **Category:** Bug / UI state
- **Branch:** `bugfix/playlist-progress`

## Source

- `src/renderer/pages/HomePage.tsx:92-129` — `handleDownloadPlaylist` unmarks the playlist only on error
- `src/renderer/state/homeState.tsx:111-125` — `markPlaylistDownloading` / `isPlaylistActive`
- `src/renderer/state/homeState.tsx:49-65` — the guard is cleared only by terminal download events
- `src/main/services/download/download-manager.ts:742-785` — returns `{ created, skipped }`; skipped entries create no jobs

## Problem

The Home page marks a playlist as active before the IPC call and clears that mark when terminal
events arrive for its entries. When every entry is skipped (`created === 0`, e.g. re-running a fully
downloaded playlist), no download events are emitted. The guard is never cleared, so:

- `isPlaylistActive` stays `true` for the session.
- The quality selector is replaced by a progress bar (`0 of N videos · 0%`).
- The `Download playlist` button is hidden, so the playlist cannot be started again.

The same happens if every created entry had already terminated before any in-progress event was
observed (for example after a renderer reload).

## Fix

- Clear the guard when a successful response reports `created === 0`, or reconcile the guard from
  the download snapshot instead of relying only on live events.
- Only treat a playlist as active when the current download state actually contains non-terminal
  entries for it.
- Consider deriving activity entirely from the shared downloads state (single source of truth).

## Resolution

- `handleDownloadPlaylist` unmarks the playlist guard when a successful response reports
  `created === 0`; the Download button therefore returns after an all-skipped run.
- The notice now says "nothing new to download" for that case while still reporting skipped count.
- Renderer test asserts the button remains available and no stuck progress bar is shown.

## Acceptance Criteria

- [ ] Starting an all-skipped playlist shows the "already downloaded" notice and leaves the
      Download button available.
- [ ] The playlist can be started again without reloading the app.
- [ ] A playlist whose entries are all terminal is not shown as active.
- [ ] Renderer test covers `created: 0` and an already-terminal playlist.
