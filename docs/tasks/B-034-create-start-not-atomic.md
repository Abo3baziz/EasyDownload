# B-034: Create + start is not atomic; a failed start leaves an orphan queued job

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / Download lifecycle
- **Branch:** `bugfix/download-lifecycle`

## Source

- `src/preload/index.ts:7-13` — `startDownload` invokes `download:create`, then `download:start`
- `src/main/services/download/download-manager.ts:651-662` — `start` can throw (state changed, IPC failure)
- `src/renderer/pages/DownloadsPage.tsx:489-529` — queued rows only offer Cancel; Retry is limited to failed/cancelled

## Problem

If `download:create` succeeds but `download:start` fails (transient IPC error, download removed
between calls, future validation added to `start`), the created record stays `queued` forever:

- It pollutes the Queue count and the Downloads list.
- There is no Start action in the UI, and Retry is rejected for `queued`.
- The only recovery is Cancel (which marks it cancelled) or an app restart.

The two-step preload flow also widens the window for other races.

## Fix

- Add a single main-process `download:create-and-start` channel, or roll back (remove) the created
  record when `start` fails.
- Alternatively expose an explicit Start action for queued downloads (also useful after reload).
- Keep the current IPC contracts structured and validated.

## Resolution

- Added a `download:create-and-start` IPC channel backed by `createAndStartDownload`, which cancels
  and removes the freshly created record if `start()` fails, then rethrows the original error.
- The preload `startDownload` now uses the single channel instead of two sequential invokes.
- Added unit tests for success and start-failure rollback.

## Acceptance Criteria

- [ ] A failed start never leaves an unusable queued record.
- [ ] Direct start failures surface the original error to the renderer.
- [ ] Tests cover create-success/start-failure.
