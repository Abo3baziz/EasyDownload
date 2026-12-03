# B-030: Download and conversion dates are shown in UTC, not local time

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / Date display
- **Branch:** `bugfix/renderer-history-polish`

## Source

- `src/shared/utils/format.ts:32-37` — `formatDate` returns `new Date(timestamp).toISOString().slice(0, 10)`
- `src/renderer/pages/DownloadsPage.tsx:603` — converted audio date
- `src/renderer/pages/DownloadsPage.tsx:654` — downloaded date
- `src/renderer/utils/history.ts:11-17,39-45` — history grouping/labels already use local calendar days

## Problem

`toISOString()` converts to UTC before taking the date. For users west of UTC (e.g. UTC−7), a
download completed at 20:00 local time is already the next UTC day and is displayed as tomorrow.
The rest of the app groups entries by local calendar day, so the metadata date can disagree with the
group header.

## Fix

- Format from local date components (or `toLocaleDateString`) instead of `toISOString()`.
- Keep date-only output stable and locale-aware; add a test with a fixed timezone/timestamp where
  the UTC and local dates differ.

## Resolution

- `formatDate` now builds the date from local year/month/day components instead of
  `toISOString()`; download and converted-audio metadata agree with local day grouping.
- Added a local late-evening timestamp test and invalid timestamps (Infinity/MAX_VALUE) coverage.
  The test is host-timezone dependent; a negative-offset CI run (`TZ=America/Los_Angeles`) is the
  discriminating check for the original UTC bug.

## Acceptance Criteria

- [ ] A timestamp late in the local day displays the local date, not the UTC date.
- [ ] Converted audio and download metadata use the same local-date behaviour as day grouping.
- [ ] Unit test covers the local-components path; CI can additionally exercise a negative UTC offset.
