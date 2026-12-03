# B-026: Conversion output race can hang FFmpeg and delete another file

- **Status:** In Review
- **Priority:** High
- **Category:** Bug / Data safety
- **Branch:** `bugfix/conversion-output-safety`

## Source

- `src/main/services/conversion/conversion-manager.ts:177-192` — output path is chosen once, before queueing
- `src/main/services/conversion/conversion-manager.ts:269-280` — a queued conversion runs later with that stale path
- `src/main/services/conversion/conversion-manager.ts:166-175` — failure/cancel deletes whatever is at `conversion.output`
- `src/main/services/ffmpeg/ffmpeg-service.ts:72-74` — `overwrite: false` omits `-y` **and** `-n`

## Evidence

Verified with the bundled FFmpeg: when the output exists and neither `-y` nor `-n` is passed, FFmpeg
prints `File '...' already exists. Overwrite? [y/N]` and waits for stdin. The app's Process Manager
opens a stdin pipe and never writes to it, so the conversion hangs indefinitely.

## Problem

Two related races:

1. **Hang:** output existence is checked when `start()` is called, not when the queued job actually
   runs. Another conversion (two sources with the same basename and target format, e.g. `clip.webm`
   and `clip.mov` both converted to `clip.mp4`) or an external process can create the output in
   between. FFmpeg then prompts and hangs forever.
2. **Data loss:** `deletePartialOutput` unconditionally unlinks the output path on failure/cancel.
   If the file was created by the other conversion, that conversion's output is deleted.

## Fix

> Related: B-006 (conversion collision handling) — this is the remaining queued/concurrent race.

- Reserve output paths across pending/running conversions (the manager is the single writer).
- Use `-n` (fail fast, never prompt) instead of omitting both flags; better, write each conversion to
  a unique temporary file in the destination directory and rename atomically on success.
- Only delete temporary files created by this attempt — never a pre-existing/final path.
- Re-check collisions when a queued conversion starts and pick a fresh name or fail clearly.

## Resolution

- Output paths are reserved synchronously (case-folded on Windows) across queued/running
  conversions; concurrent starts cannot claim the same path, and a new conversion never reuses a
  reserved or existing path.
- FFmpeg writes to a short unique hidden temp file (`.ed-<uuid><ext>`) in the destination directory.
- On success the temp file is published with a no-overwrite hard link. Filesystems without hard-link
  support fall back to `copyFile(..., COPYFILE_EXCL)` + temp unlink, so publication never overwrites
  an existing file. On failure/cancel only that temp file is deleted.
- The final output is re-checked before publishing; if it appeared externally, a fresh suffixed path
  is chosen and recorded on the conversion.
- `overwrite: false` now passes `-n`, so FFmpeg can never enter an interactive overwrite prompt.
- Added tests for temp/publish success, direct publish/no-overwrite, failure/cancel temp cleanup,
  short temp names, queued and concurrent output reservation, and a final file appearing during
  encoding.

## Acceptance Criteria

- [ ] A queued conversion can never enter an interactive FFmpeg prompt.
- [ ] Two conversions with colliding basenames produce distinct outputs or one fails cleanly.
- [ ] A failed/cancelled conversion never deletes a file it did not create.
- [ ] Tests cover the queued-collision and pre-existing-output paths.
