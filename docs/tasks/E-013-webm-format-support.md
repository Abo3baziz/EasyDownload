# E-013: Allow WebM/VP9/Opus downloads

- **Status:** In Review
- **Priority:** Medium
- **Category:** Enhancement / Formats
- **Branch:** `feature/webm-and-temp-isolation`

## Source

- `src/main/services/media/normalize.ts:46-54` — `isUsableFormat` rejects every `webm` format
- `src/main/services/media/normalize.ts:133-143` — playlist presets reuse the same filter, including `audio`
- `PROJECT_PROGRESS.md` (conversion notes) — only **conversion** of WebM/VP9 is intentionally not offered
- `src/renderer/components/ConversionControl.tsx:5-26` — conversion options are already a separate, limited list

## Problem

The WebM exclusion was intended for the conversion feature, but it is applied to format listing and
downloads too:

- Home never offers VP9/AV1 WebM video formats, even though yt-dlp can download them.
- The playlist "Audio" preset can never choose Opus/WebM audio, so it falls back to M4A even when a
  higher-quality Opus stream exists.
- Users of WebM-first platforms cannot download the native format at all.

Downloading WebM is independent of offering a WebM conversion UI.

## Fix

- Separate "format is downloadable" from "format can be converted by the UI".
- Allow WebM video/audio in `normalizeFormats` and in playlist preset resolution.
- Choose a compatible merge container: WebM (VP9/AV1 + Opus) or MKV when streams are mixed; do not
  attempt to merge incompatible WebM video with M4A audio into MP4.
- Keep the conversion dropdown limited as today (or add WebM conversion separately).
- Add tests for format listing, audio-preset selection, and merge-container choice.

## Resolution

- WebM formats are now listed and downloadable; the conversion UI remains limited to its existing
  codec list.
- Video-only merges choose a compatible audio stream: WebM/Opus for WebM video, M4A/AAC for MP4,
  and Matroska when containers or codecs are mixed.
- The playlist Audio preset now prefers the highest-bitrate audio stream, including Opus/WebM.
- Downloads use a relative output template with `--paths home:<directory>` so
  `--paths temp:<job>` is honored.
- Added normalize, merge-selection, yt-dlp argument, and manager tests.

## Acceptance Criteria

- [ ] WebM formats appear in the Home format list.
- [ ] WebM video-only formats download with a compatible audio merge.
- [ ] The Audio preset can select Opus/WebM audio.
- [ ] Existing MP4 flows are unchanged.
