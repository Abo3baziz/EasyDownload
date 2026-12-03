# B-022: Disk and permission failures are misclassified as network errors and retried

- **Status:** In Review
- **Priority:** Medium
- **Category:** Bug / Error mapping
- **Branch:** `bugfix/ytdlp-recovery`

## Source

- `src/main/services/ytdlp/ytdlp-service.ts:267-304` — `toDownloadError` checks the network regex before the filesystem regex
- `src/main/services/ytdlp/ytdlp-service.ts:306-320` — `isTransientDownloadFailure` matches "unable to download video data"
- `src/main/services/download/download-manager.ts:426-435` — uses the transient matcher to auto-retry

## Problem

The network pattern runs first, so common local failures are reported as network errors:

```text
ERROR: unable to download video data: [Errno 28] No space left on device
ERROR: unable to download video data: [Errno 13] Permission denied
```

Both contain `unable to download video data`, which matches `TRANSIENT_FAILURE_PATTERNS` and the
network branch in `toDownloadError`. The download is retried four times with backoff (~30s) and the
user sees a misleading `NetworkError` instead of the free-space/permission problem. Retrying cannot
help and delays useful feedback.

## Fix

> Related: B-017 (yt-dlp error reporting) and B-021 (inspection retry classification).

- Check filesystem/disk/permission patterns **before** the network patterns in `toDownloadError`.
- Make `isTransientDownloadFailure` return `false` for `ENOSPC` / "No space left" / permission
  denied / read-only destination, even when the message also says "unable to download".
- Add regression tests using realistic yt-dlp output lines.

## Resolution

- `toDownloadError` checks filesystem/disk/permission patterns before permanent/network patterns.
- `isTransientDownloadFailure` returns false for filesystem failures, so no auto-retry is scheduled.
- Filesystem patterns cover ENOSPC/EACCES, missing paths, invalid/long names, and common Windows error
  codes. Error text is taken from stderr (or stdout with progress lines removed), so a title such as
  "Permission to Dance" in a `Destination:` line cannot trigger a filesystem classification.
- Added regression tests for ENOSPC/EACCES, `No such file or directory`, over-long filenames, and a
  Destination line containing a filesystem keyword.

## Acceptance Criteria

- [ ] No-space and permission failures surface as `FilesystemError`, once, with no auto-retry.
- [ ] Genuine HTTP 403/429/5xx and connection failures still retry.
- [ ] Unit tests cover both classifications.
