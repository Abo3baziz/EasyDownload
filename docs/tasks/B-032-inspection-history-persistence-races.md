# B-032: Inspection-history persistence has write races and never stores dedupe

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / Persistence
- **Branch:** `bugfix/renderer-history-polish`

## Source

- `src/main/services/history/inspection-history-manager.ts:77-88` — `persist()` writes immediately with no queue
- `src/main/services/history/inspection-history-manager.ts:128-181` — `add`/`remove` mutate then await parallel saves
- `src/main/services/history/inspection-history-manager.ts:52-65` — duplicate URLs are deduped only in memory
- Compare: `src/main/services/download/download-manager.ts:89,126-137` and
  `src/main/services/conversion/conversion-manager.ts:39,69-82` serialize writes through `persistChain`

## Problem

Two inspections (multiple windows, rapid IPC calls, or a delete racing an add) can run `persist()`
concurrently. Each call snapshots the map and starts its own atomic write. If the older snapshot's
write lands last, the file loses the newer entry even though both `add()` calls returned success.

Separately, the documented load-time cleanup of legacy duplicate URLs is only applied to the
in-memory map. The duplicate records remain in `inspection-history.json` forever, so every launch
repeats the dedupe and the file never shrinks.

## Fix

> Related: R-001 (shared persistent-collection abstraction).

- Serialize writes with a `persistChain` (or the shared persistent-collection abstraction from R-001).
- After load-time dedupe/prune, persist the cleaned list once (respecting rollback/reporting rules).
- Add a test with concurrent `add()` calls and a slow store.

## Resolution

- Persistence now runs through a serialized `persistChain`, so concurrent add/remove calls cannot
  let an older snapshot overwrite a newer one.
- Load-time legacy dedupe is written back to the file (with the existing log-on-failure behavior).
- Added tests for concurrent adds and persisted dedupe.

## Acceptance Criteria

- [ ] Concurrent adds/removes never drop a successfully added entry from disk.
- [ ] Legacy duplicate records are removed from the file on load.
- [ ] Persistence failure still rolls back the in-memory change.
- [ ] Tests cover both cases.
