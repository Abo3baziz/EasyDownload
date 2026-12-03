# B-023: Destination-fallback filenames do not match yt-dlp sanitization

- **Status:** In Review
- **Priority:** Medium
- **Category:** Bug / File path recovery
- **Branch:** `bugfix/ytdlp-recovery`

## Source

- `src/main/utils/filename.ts:1-6` — replaces Windows-illegal characters with `_`
- `src/main/services/download/download-manager.ts:469-485` — `deriveCompletedDestination` builds the expected file name
- `src/main/services/download/download-manager.ts:525-549` — `findMatchingFile` backfills legacy/history records
- `src/main/services/download/download-manager.ts:1009-1012` — `titleVariants` only tries the raw and underscore-sanitized title

## Evidence

Verified against the bundled yt-dlp `2026.08.19` with a real download whose title contained
`A: B/C * D? E" F< G> H| I \ J`. yt-dlp wrote the file with its own full-width replacements, not
underscores:

```text
: → U+FF1A   / → U+29F8   * → U+FF0A   ? → U+FF1F   " → U+FF02
< → U+FF1C   > → U+FF1E   | → U+FF5C   \ → U+29F9
```

Actual written name:
`A： B⧸C ＊ D？ E＂ F＜ G＞ H｜ I ⧹ J [abc] [0].mp4`

The app produces `A_ B_C _ D_ E_ F_ G_ H_ I _ J ...`, so neither `titleVariants` entry matches.

## Problem

Destination recovery from known template parts (`deriveCompletedDestination`) and history backfill
(`findMatchingFile`) rely on the app's `sanitizeFilename`. yt-dlp uses different sanitization, so
both mechanisms fail for any title containing `: / \ * ? " < > |` — very common in video titles.

`--print after_move:filepath` normally captures the real path, but the fallback exists specifically
for paused/cancelled captures and legacy history records, where it now silently fails.

## Fix

> Related: B-009 addressed the unsanitized-title case but only added the `_` variant, which does
> not match yt-dlp's actual output.

- Prefer matching by the stable suffix `[<mediaId>] [<formatId>].<ext>` (with a uniqueness check)
  instead of reconstructing the title exactly.
- Or mirror yt-dlp's sanitizer in a dedicated helper, with `--windows-filenames` /
  `--restrict-filenames` kept in sync with the download arguments.
- Add fixtures for the characters above to `filename.test.ts` and download-manager tests.

## Resolution

- Added `sanitizeYtDlpFilename`, mirroring yt-dlp's full-width replacements and timestamp handling,
  and use it for the fast destination candidate.
- Destination derivation uses an exact `[<mediaId>] [<formatId>].<ext>` suffix match via the directory
  listing, so the title transformation does not matter.
- History backfill tries a title-anchored match first (raw, yt-dlp-sanitized, and underscore variants)
  and only falls back to a wildcard suffix for records without a title. This keeps multi-file
  folders working and avoids attaching a different file when the record's own file is gone.
- Added tests for full-width titles, unpredictable titles recovered by media id, multi-file title
  selection, missing-title non-attachment, and the existing sanitization/backfill cases.

## Acceptance Criteria

- [ ] A completed download whose title contains every illegal character is still recovered when
      the print capture is missing.
- [ ] Legacy backfill finds the same file without ambiguity.
- [ ] No two files are ever treated as a unique match.
