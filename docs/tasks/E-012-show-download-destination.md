# E-012: Show the destination path for completed downloads (FR-013 gap)

- **Status:** Open
- **Priority:** Low
- **Category:** Feature / UI
- **Branch:** `feature/download-destination-metadata`

## Source

- `docs/REQUIREMENTS.md:334-343` — history must show filename, file size, source, **and destination**
- `src/renderer/pages/DownloadsPage.tsx:476-483` — only filename and size are rendered
- `src/renderer/pages/DownloadsPage.tsx:628-671` — metadata has no destination entry
- `src/shared/types/download.ts:31-32` — `destination`/`directory` are persisted

## Problem

Completed downloads persist the full destination path, but the UI never displays it. The only way to
learn where a file went is `Open File Location`. Users comparing multiple download folders or
checking a file in another app cannot see the path, and FR-013 explicitly lists it as history data.

## Fix

- Add a "Location" metadata row showing the directory (or full path) with a tooltip/title for the
  full value and optional copy action.
- Keep long paths from breaking the layout (truncate in the middle or end).
- Use the persisted destination; show a fallback for legacy records without one.

## Acceptance Criteria

- [ ] Completed downloads show their destination directory/path.
- [ ] Long paths render without layout breakage.
- [ ] Records without a path degrade gracefully.
- [ ] Renderer test asserts the path is shown.
