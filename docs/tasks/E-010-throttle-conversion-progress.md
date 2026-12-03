# E-010: Throttle conversion progress IPC broadcasts

- **Status:** Open
- **Priority:** Low
- **Category:** Enhancement / Performance
- **Branch:** `chore/conversion-progress-throttle`

## Source

- `src/main/services/conversion/conversion-manager.ts:132,141` — every FFmpeg progress callback calls `update`
- `src/main/services/conversion/conversion-manager.ts:84-96` — each `update` emits to listeners
- `src/main/ipc/index.ts:131-135` — every conversion update is sent to every window
- `src/main/ipc/broadcast-throttle.ts` — download progress is already throttled to 200 ms

## Problem

FFmpeg `-progress` emits a block many times per second; each line becomes a state update, an IPC
message, and a React state copy/re-render. A single conversion can send hundreds of events per minute
to every window. Download progress was already fixed the same way (E-001), but conversions were not.

## Fix

> Related: E-001 (download progress throttling).

- Reuse the broadcast throttle (or an equivalent per-conversion throttle) for `conversion:state`.
- Always deliver status transitions (queued/running/completed/failed/cancelled) immediately; throttle
  only progress-bearing running updates.
- Optionally coalesce progress in the manager instead of the IPC layer.

## Acceptance Criteria

- [ ] Running conversions emit progress at a bounded rate (e.g. ≤5/s).
- [ ] Terminal conversion states are never throttled.
- [ ] UI progress still updates smoothly.
- [ ] Tests assert throttling and terminal delivery.
