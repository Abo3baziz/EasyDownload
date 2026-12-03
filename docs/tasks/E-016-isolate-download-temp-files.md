# E-016: Isolate and clean per-download temporary files

- **Status:** In Review
- **Priority:** Medium
- **Category:** Enhancement / Filesystem hygiene
- **Branch:** `feature/webm-and-temp-isolation`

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

## Resolution

- Each download gets a dedicated directory under `<userData>/download-temp/<job-id>-<hash>`; yt-dlp writes
  partials, fragments, and merge inputs there via `--paths temp:`.
- Temp directories are removed on completion, failure, cancellation (including queued jobs with
  retained retry data), history deletion, and for all jobs except paused ones on quit.
- Paused jobs mark their record `tempRetained`, so their temp directory survives a clean restart and
  startup pruning keeps only marked directories; Retry clears the marker once it runs.
- Windows process termination now force-kills the whole yt-dlp process tree first, so cancellation
  actually stops the PyInstaller child instead of leaving it writing in the background.
- Added unit tests plus integration tests with the bundled yt-dlp that cancel a throttled local
  download and run a successful download, verifying the output directory stays empty/clean and the
  job temp directory is removed. The release workflow downloads yt-dlp before running tests.

## Acceptance Criteria

- [ ] Cancelling at any phase leaves no yt-dlp temp artifacts in the download directory.
- [ ] Failed/cancelled records can be deleted without leaving orphan temp files.
- [ ] App quit cleans job temp directories.
- [ ] Retry still resumes where intended.
- [ ] Integration test with the bundled yt-dlp verifies cleanup.
