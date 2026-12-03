# E-014: Bound download history growth

- **Status:** In Review
- **Priority:** Low
- **Category:** Enhancement / Persistence
- **Branch:** `feature/history-retention-cleanup`

## Source

- `src/main/services/download/download-manager.ts:126-137` — every terminal record is persisted forever
- `src/main/services/download/download-manager.ts:869-872` — the full list is returned to the renderer
- `src/main/services/history/inspection-history-manager.ts:6,90-119` — inspection history already has a 30-day retention policy
- `src/renderer/pages/DownloadsPage.tsx:215-219` — all records are rendered (grouped, no pagination)

## Problem

Download history is unbounded. Heavy users accumulate thousands of terminal records; `history.json`
grows indefinitely, the initial `download:list` payload grows with it, and every Downloads render
filters/groups the entire list. Inspection history has a retention window; download history does not.
Converted audio records are linked to source downloads, so pruning must not orphan them.

## Fix

- Define a retention policy (e.g. latest N terminal records or 90/180 days), configurable or documented.
- Prune on load/save with the same reliable pattern as inspection history; preserve active jobs and
  optionally keep entries linked to conversions.
- Alternatively keep the data but paginate/virtualize the list (larger change).
- Ensure pruning is propagated to the renderer (unlike the current silent file prune).

## Resolution

- Download history is bounded to the newest 500 terminal records (`MAX_TERMINAL_HISTORY`) by
  `updatedAt`; active/queued records are never persisted or pruned.
- Older terminal records referenced by conversion history are retained so converted-file metadata is
  never orphaned. The protected input paths are supplied by the Conversion Manager once per prune.
- Pruning runs on load and on every terminal save once the limit is exceeded, is written atomically,
  and broadcasts `download:deleted` for removed records so renderer lists/counts stay accurate.
- Added boundary, protected-record, active-record, and deletion-event tests.

## Acceptance Criteria

- [ ] History size is bounded by a documented rule.
- [ ] Active/queued records are never pruned.
- [ ] Linked converted-audio metadata remains consistent.
- [ ] Renderer counts/list reflect pruned records.
- [ ] Tests cover the pruning boundary.
