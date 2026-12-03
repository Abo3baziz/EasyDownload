# B-035: Nullable yt-dlp fields are not normalized

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / Robustness
- **Branch:** `bugfix/ytdlp-recovery`

## Source

- `src/main/services/ytdlp/types.ts:20-37` — `duration`, `fps`, `entries` are typed as non-nullable optionals
- `src/main/services/media/normalize.ts:5-14` — passes `raw.duration` straight through
- `src/main/services/media/media-service.ts:58-71` — reads `entry.url` from every playlist entry
- `src/main/services/download/download-manager.ts:979-998` — same for playlist entries at download time
- `src/renderer/pages/DownloadsPage.tsx:633-637,651-653` — checks only `!== undefined`

## Problem

yt-dlp JSON uses `null` for unknown values (common for `duration` on live/unknown media and
occasionally for `fps`). The TypeScript types and renderer checks treat `null` as present:

- `formatDuration(null)` returns `00:00` instead of hiding the value.
- `String(null)` renders `FPS null` in the metadata list.
- Playlist entries can be `null`/incomplete for unavailable items; dereferencing `entry.url`
  throws, turning a partial playlist into an `UnknownError` instead of skipping the entry.

## Fix

- Normalize yt-dlp JSON at the boundary: convert `null` to `undefined` and filter null/invalid
  playlist entries.
- Update the `YtDlp*` types to reflect nullable input while keeping the normalized app types clean.
- Add tests for `duration: null`, `fps: null`, and a null playlist entry.

## Resolution

- Updated the `YtDlp*` types to model nullable metadata and nullable playlist format/entry records.
- Normalization converts `null` duration/thumbnail/uploader to `undefined`, filters null formats and
  playlist entries, and narrows codecs with a null-safe `isRealCodec`.
- Renderer formatting helpers now accept null for legacy records, and metadata checks use `!= null`,
  so old history with `duration: null`/`fps: null` no longer renders `00:00` or `FPS null`.
- Added tests for null metadata, null codecs, null format records, null playlist entries (inspection
  and playlist download), and null formatting.

## Acceptance Criteria

- [ ] Unknown duration/FPS are omitted from the UI instead of showing `00:00`/`null`.
- [ ] A playlist containing a null/unusable entry still inspects and downloads the remaining entries.
- [ ] Tests cover the nullable cases.
