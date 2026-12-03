# E-016: Isolate and clean per-download temporary files

- **Status:** Open
- **Priority:** Medium
- **Category:** Enhancement / Filesystem hygiene
- **Branch:** `feature/download-temp-isolation`

## Source

- `src/main/services/ytdlp/ytdlp-service.ts:81-112` — `-o` writes partials/fragments directly into the final download directory
- `src/main/services/download/download-manager.ts:213-224` — cleanup only tries `destination`, `.part`, and `.ytdl`
- `src/main/services/download/download-manager.ts:450-456` — cancellation cleans only when a destination was captured
- `docs/REQUIREMENTS.md:255-262` — FR-008 requires avoiding unnecessary temporary files after cancellation

## Problem

yt-dlp writes `.part` files, fragment files (`.part-Frag*`), and intermediate merge streams next to the
final output. The app's cleanup list covers only three names and only when a destination was captured;
cancelling during inspection/early download or a permanent failure can leave fragments and temporary
streams in the user's download folder indefinitely. Deleting a failed/cancelled history record does
not remove them either, because deletion is metadata-only.

## Fix

- Give each job a dedicated temp directory (yt-dlp `--paths temp:<dir>` or `--paths home` + template
  separation under the app's temp area) and clean it on cancellation, failure, deletion, and shutdown.
- Keep the final file in the user's chosen directory only.
- Use the same job temp directory for merge intermediates so cleanup is a single recursive delete.
- Preserve resumable data only while the record can be retried (document the policy).

## Acceptance Criteria

- [ ] Cancelling at any phase leaves no yt-dlp temp artifacts in the download directory.
- [ ] Failed/cancelled records can be deleted without leaving orphan temp files.
- [ ] App quit cleans job temp directories.
- [ ] Retry still resumes where intended.
- [ ] Integration test with the bundled yt-dlp verifies cleanup.
