# B-028: History snapshot merge can overwrite pending refreshes

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / State reconciliation
- **Branch:** `bugfix/download-lifecycle`

## Source

- `src/renderer/state/historyState.tsx:54-60` — `mergeHistory([...pending, ...result.data])`
- `src/renderer/state/historyState.tsx:117-123` — later entries win in the map
- `src/renderer/state/historyState.tsx:48-52` — delete events have no tombstone

## Problem

`HistoryStateProvider` merges live events that arrived during the initial load *before* the snapshot.
Because the map later-wins, snapshot records overwrite pending records with the same id. A re-inspection
that refreshed an entry (same id, newer `createdAt`/thumbnail) while `listInspectionHistory()` was in
flight can therefore be reverted in the UI to the stale snapshot until the next refresh.

Deletion has a related gap: a delete event received during loading filters the pending list but the
snapshot can reintroduce the record because no tombstone is recorded (contrast with
`downloadState.tsx:58-61`).

## Fix

- Apply pending events after the snapshot (`[...result.data, ...pending]`), or merge with
  timestamp-aware precedence.
- Track deleted ids during the load window and filter them out of the snapshot (same pattern as
  downloads).
- Add provider tests with a delayed `listInspectionHistory` response.

## Resolution

- Pending events are now applied after the snapshot, so a refresh during initial load wins.
- Delete events received while loading populate a tombstone set that filters both the snapshot and
  pending updates, so an update arriving after a delete cannot resurrect the entry.
- A rejected IPC list request now sets an error and finishes loading instead of leaving the section
  stuck on "Loading history…".
- Added provider tests covering refresh + delete + update-after-delete and a rejected list request.

## Acceptance Criteria

- [ ] A refresh received during initial load is not reverted by the snapshot.
- [ ] A delete received during initial load is not resurrected by the snapshot.
- [ ] Tests cover both interleavings.
