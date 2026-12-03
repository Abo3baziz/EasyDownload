# B-021: Permanent inspection failures are auto-retried as transient

- **Status:** In Review
- **Priority:** Medium
- **Category:** Bug / Retry behaviour
- **Branch:** `bugfix/ytdlp-recovery`

## Source

- `src/main/services/download/download-manager.ts:350-364` — retries whenever the inspection error code is `NetworkError`
- `src/main/services/ytdlp/ytdlp-service.ts:240-265` — `toInspectionError` classifies permanent media errors as `NetworkError`
- `src/main/services/ytdlp/ytdlp-service.ts:306-320` — `isTransientDownloadFailure` exists, but is only used for download-phase failures

## Problem

The inspection catch block treats every `NetworkError` as transient. `toInspectionError` returns
`NetworkError` for messages such as "Video unavailable", geo-restricted content, and HTTP 403/404.
Those failures are permanent, so the job waits through four retries (2s + 4s + 8s + 16s, ~30s) and
shows "Retrying (n)" before failing. This contradicts the documented behaviour that permanent
failures (unavailable, geo-restricted, private, bot checks) are never retried.

The download-phase path already distinguishes transient from permanent via
`isTransientDownloadFailure(result)`; inspection does not have an equivalent.

## Fix

> Related: E-003 (transient retry) and B-022 (error classification).

- Classify the inspection process result before scheduling a retry, using the same transient
  patterns (or a dedicated inspection classifier that shares the permanent-failure list).
- Map permanent inspection failures to a non-retryable error (e.g. `DownloadError` /
  `UnsupportedMediaError`) or carry a `transient` hint.
- Keep retrying genuine connection/timeout/rate-limit failures.

## Resolution

- `toInspectionError` classifies permanent failures first as `DownloadError`, transient failures as
  `NetworkError`, and other fetch failures as non-retryable `DownloadError`. HTTP 404/410 and
  permanent media messages are never retried; HTTP 403 responses remain retryable because they are
  commonly a rate-limit/bot signal.
- Process timeouts, DNS failures, unreachable networks, TLS/connection EOFs, and HTTP 5xx/429 are
  classified as retryable `NetworkError`.
- Error patterns are matched against yt-dlp's stderr (or stdout with progress lines removed), so a
  video title in a `Destination:` line cannot change the classification.
- `DownloadManager` therefore only auto-retries genuine transient inspection failures (it already
  keyed retries on `NetworkError`).
- Added permanent (unavailable/geo/bot/404), transient (503/timeout/DNS/unreachable), and
  Destination-title regression tests.

## Acceptance Criteria

- [ ] Unavailable, geo-restricted, private, and bot-check inspections fail immediately without
      retry or retry indicator.
- [ ] Connection/timeout/429 failures still retry up to the configured limit.
- [ ] Tests cover at least one permanent and one transient inspection failure.
