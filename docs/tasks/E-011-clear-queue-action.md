# E-011: Add a "Clear queue" action (FR-012 gap)

- **Status:** In Review
- **Priority:** Medium
- **Category:** Feature / Queue
- **Branch:** `feature/queue-and-location`

## Source

- `docs/REQUIREMENTS.md:312-324` — FR-012 requires "Allow clearing the queue"
- `src/shared/constants/ipc.ts:2-32` — no clear-queue channel
- `src/main/services/download/download-manager.ts:788-794` — only per-playlist cancellation exists
- `src/renderer/pages/DownloadsPage.tsx:489-529` — only per-item Cancel

## Problem

FR-012 explicitly requires clearing the queue, but the app only supports cancelling downloads one at a
time. With a large playlist or many queued downloads, the user must click Cancel for every row. There
is no queue-level action in the Queue section.

## Fix

- Add a main-process operation (e.g. `download:clear-queue`) that:
  - cancels/removes all `queued` jobs (and optionally `paused` jobs, clearly defined),
  - leaves active downloads running unless explicitly included,
  - emits state updates and persists terminal records exactly like per-item cancel.
- Add a Queue header action with a confirmation and a result summary (e.g. "5 downloads cancelled").
- Keep playlist-level semantics intact.

## Resolution

- Added `download:clear-queue`, which cancels every `queued` download through the existing cancel
  path and returns the updated list. Active and paused downloads are left untouched, so paused
  partial files are not deleted by a bulk action.
- Cancellations are persisted once at the end rather than one write per job.
- The Queue section shows Clear queue only when a queued download exists; the button tooltip
  clarifies that active/paused downloads keep running.
- Added manager and renderer tests (mixed, empty, queued-only) and updated architecture docs.

## Acceptance Criteria

- [ ] The Queue section offers a Clear queue action when queued downloads exist.
- [ ] All queued jobs move to cancelled (or the agreed terminal state) and are persisted.
- [ ] Active downloads are not silently killed unless the UX says so.
- [ ] Tests cover empty queue, queued jobs, and mixed active/queued states.
