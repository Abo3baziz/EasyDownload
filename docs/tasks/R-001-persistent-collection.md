# R-001: Extract shared persistent-collection abstraction

- **Status:** In Review
- **Priority:** Medium
- **Category:** Refactoring
- **Branch:** `refactor/persistent-collection`
- **Tracking Issue:** [#62](https://github.com/Abo3baziz/EasyDownload/issues/62)

## Source

- `src/main/services/download/download-manager.ts:81-115`
- `src/main/services/conversion/conversion-manager.ts:41-76`
- `src/main/services/history/inspection-history-manager.ts:45-88`

## Problem

Three near-identical implementations of `ensureLoaded` + memoized load promise + serialized `persistChain`, with inconsistent error policies (silent swallow vs log vs throw) and rollback logic in only some paths. Any persistence fix (e.g., B-005 atomic writes) must be applied three times.

## Current State

`createJsonStore<T>` provides the shared JSON file handling, and `createPersistentCollection<T>` now owns the collection lifecycle used by the Download, Conversion, and Inspection History managers. See Resolution.

## Approach

- Introduce a `PersistentCollection<T>` helper owning: lazy load, memoized load promise, serialized writes, and one error policy.
- Migrate the three managers onto it; keep their public APIs unchanged.
- Land after or together with B-005 so atomic writes are built in once.

## Resolution

- Added `createPersistentCollection<T>` in `src/main/services/persistence/persistent-collection.ts`. It owns lazy loading, the memoized load promise, serialized writes, serialized mutations, and the shared failure policy.
- Migrated the Download, Conversion, and Inspection History managers without changing their public APIs. Rollback and reported failures keep their existing behavior, and `createJsonStore` remains the storage layer.
- Added focused helper tests; the existing manager tests pass unchanged.

## Acceptance Criteria

- [ ] Single implementation of load/persist lifecycle used by all three managers.
- [ ] Behavior-preserving; existing manager tests pass unmodified (or with minimal updates).
