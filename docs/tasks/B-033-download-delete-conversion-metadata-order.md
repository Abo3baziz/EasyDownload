# B-033: Download deletion removes conversion metadata before the download

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / Data consistency
- **Branch:** `bugfix/download-lifecycle`

## Source

- `src/main/ipc/index.ts:53-60` — `download:delete` calls `conversions.removeForInput()` first, then `downloads.remove()`
- `src/main/services/conversion/conversion-manager.ts:306-332` — removes and persists conversion records
- `src/main/services/download/download-manager.ts:796-861` — can fail and restore the download record on persistence failure

## Problem

The two deletions are separate persisted operations with no transaction. If conversion metadata is
removed successfully but `downloads.remove()` fails (e.g. `history.json` write failure), the handler
throws after the download has already been restored. The download is still visible, but its linked
converted-audio metadata is permanently gone even though the source and converted files still exist.

The reverse order has a smaller failure surface: leaving stale conversion metadata is recoverable
(the record no longer points at a download and can be cleaned later).

## Fix

- Remove the download first; only then remove linked conversion metadata.
- If conversion cleanup fails, report it without resurrecting the download (or implement a
  compensating/transactional flow).
- Ensure the renderer receives the download deletion even when conversion cleanup fails.

## Resolution

- Extracted `deleteDownloadWithLinkedConversions`: it preflights linked active conversions (refusing
  the deletion before anything is changed), removes the download first, and only then deletes linked
  conversion metadata.
- If download removal fails, conversion cleanup is never called; the existing record and metadata
  remain intact. If post-removal cleanup fails, the download stays deleted and the stale metadata is
  logged rather than reported as a false deletion failure.
- Added unit tests for ordering, active-conversion refusal, download-removal failure, post-removal
  cleanup failure, and records without a destination.

## Acceptance Criteria

- [ ] A simulated download-removal failure leaves download and conversion metadata intact.
- [ ] A successful download removal still removes linked conversion metadata.
- [ ] Tests cover both failure orders.
