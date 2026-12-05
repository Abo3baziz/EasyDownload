# R-002: Extract job registry/scheduler from DownloadManager

- **Status:** In Review
- **Priority:** Medium
- **Category:** Refactoring
- **Branch:** `refactor/download-job-scheduler`
- **Tracking Issue:** [#63](https://github.com/Abo3baziz/EasyDownload/issues/63)

## Source

- `src/main/services/download/download-manager.ts` — job maps and queue scheduling
- `src/main/services/download/job-registry.ts`
- `src/main/services/download/queue-scheduler.ts`

## Problem

`DownloadManager` carried `jobs`, `configs`, `queue`, `activeIds`, `executionPromises`, `handles`, `mediaOptionsById`, `mediaMetaById`, `pauseRequests`, and `cancelRequests` as closures. The interactions between these collections are where state-machine bugs live (see B-002 cancel/retry race).

## Current State

Download job state lives in `JobRegistry`, and queue scheduling lives in `QueueScheduler`. `DownloadManager` keeps the public API and delegates to both. See Resolution.

## Approach

- Extract a `JobRegistry` (job/config/meta maps) and a `QueueScheduler` (queue, activeIds, execution promises).
- Make ownership explicit: only the scheduler mutates queue/active state; generation tokens per execution prevent stale-cleanup bugs.
- Coordinate with B-002 — fixing the race first may be simpler; refactor can follow.

## Resolution

- Added `createJobRegistry` in `src/main/services/download/job-registry.ts`. It owns job records, download configurations, resolved media options and metadata, process handles, pause/cancel/shutdown requests, transient attempts, and retry timers.
- Added `createQueueScheduler` in `src/main/services/download/queue-scheduler.ts`. It is the only owner of the pending queue, active ids, execution promises, concurrency-limit resolution, and per-playlist serialization. Each execution gets a generation token, and its finalizer releases the slot only if that generation is still current.
- `DownloadManager` now orchestrates the two modules for creation, execution, cancellation, retries, history persistence, and shutdown. Public methods and IPC contracts are unchanged.
- Added focused registry and scheduler tests; the existing Download Manager tests pass unchanged.

## Acceptance Criteria

- [ ] DownloadManager reduced to orchestration over extracted modules.
- [ ] All existing download-manager tests pass; new tests cover cancel/retry/pause interleavings.
