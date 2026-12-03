# E-009: Surface completed video conversions with open/location actions

- **Status:** In Review
- **Priority:** Medium
- **Category:** Enhancement / UI
- **Branch:** `feature/conversion-results-throttle`

## Source

- `src/renderer/components/ConversionControl.tsx:63-99` — completed conversions fall through to the start form; only failed/cancelled results are shown
- `src/renderer/pages/DownloadsPage.tsx:569-616` — only `extractAudio` conversions are listed/opened
- `src/main/services/conversion/conversion-manager.ts:69-82` — only completed `extractAudio` conversions are persisted

## Problem

Audio extractions are surfaced under their source download with an `Open audio file` action, but a
completed MP4/MKV **video** conversion has no result UI:

- No confirmation that the conversion finished.
- No way to open the converted file or its folder from the app.
- The output is not persisted, so after navigating away/restarting the app the conversion is invisible
  even though the file exists on disk.

PROJECT_PROGRESS describes conversion with "open-converted-file actions", and users reasonably expect
the same treatment for video conversions.

## Fix

- Render the latest completed conversion (any type) with its output format and
  Open / Open File Location actions, similar to `ConvertedAudioList`.
- Show recent conversions for an input rather than only the latest, so multiple outputs remain
  reachable during the session.
- Optionally persist completed video conversion metadata (reusing the existing JSON store and
  `history:clear` flow) so results survive restarts.

## Resolution

- The per-download converted list now shows every completed conversion (audio and video), with a
  kind label, output format, size, date, Open converted file, and Open File Location actions.
- Completed video conversions are now persisted alongside audio extractions and cleared with
  download history.
- The converted-file list deduplicates records that share an output path, keeping the newest.
- Added renderer tests for a completed video conversion/open action, persisted video reload, and
  output-path dedupe.

## Acceptance Criteria

- [ ] A completed MP4/MKV conversion is visible with an open-file action.
- [ ] The action uses the existing guarded IPC channels.
- [ ] Multiple completed conversions for one download are not silently hidden.
- [ ] If persisted, video conversions are cleared with download history consistently.
