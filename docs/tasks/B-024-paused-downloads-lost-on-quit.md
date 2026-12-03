# B-024: Paused downloads are silently discarded on quit

- **Status:** In Review
- **Priority:** Medium
- **Category:** Bug / Lifecycle
- **Branch:** `bugfix/download-lifecycle`

## Source

- `src/main/services/download/download-manager.ts:886-907` — `shutdown()` cancels `queued` and `ACTIVE_STATUSES`, then `continue`s for everything else
- `src/main/services/download/download-manager.ts:126-137` — only terminal statuses are persisted
- `src/main/index.ts:87-99` — app quit awaits `downloads.shutdown()`

## Problem

`paused` is not in `ACTIVE_STATUSES` and is not terminal, so `shutdown()` skips it entirely. On quit:

1. The paused record is not persisted (history contains terminal records only).
2. The yt-dlp partial file remains in the download directory.
3. After restart the paused download is gone from the UI, and its partial file has no owning entry,
   so it cannot be resumed or retried.

Queued and actively downloading jobs are converted to `cancelled` and persisted correctly; paused
jobs are the outlier.

## Fix

- Handle `paused` in `shutdown()`: either mark it `cancelled` and persist it (keeping partial files so
  Retry resumes with `--continue`), or persist the paused state and offer resume after restart.
- If cancellation is chosen, ensure the recorded destination/partial information remains usable.
- Add a shutdown test with a paused job and assert the persisted state.

## Resolution

- `shutdown()` now marks `paused` records `cancelled` and persists them, while adding a shutdown
  cancellation flag so a live inspection cannot start the download during quit and late progress
  callbacks are ignored. Partial files are kept for Retry (yt-dlp's default `--continue` resumes).
- Pending transient-retry timers and attempt counters are cleared before and after executions settle,
  so an inspection failure cannot schedule a retry during shutdown.
- Added tests for pause-during-inspection, paused-download shutdown, and late progress after
  shutdown.

## Acceptance Criteria

- [ ] Quitting with a paused download leaves a visible record after restart.
- [ ] The user can retry/resume that record instead of re-downloading from zero.
- [ ] Partial files are either resumed or cleaned up deliberately, never orphaned.
- [ ] Shutdown test covers queued, active, paused, and terminal jobs.
