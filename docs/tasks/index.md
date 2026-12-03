# Tasks Index

Tracking file for bugs and fixes identified during project analysis (2026-08-25), extended by the
2026-12-03 deep review.

Each task has its own file. Update the Status column here when a task changes state.

## Status Legend

| Status      | Meaning                                  |
| ----------- | ---------------------------------------- |
| Open        | Not started                              |
| In Progress | A branch exists and work is ongoing      |
| In Review   | Implemented, awaiting review             |
| Done        | Implemented, verified, merged            |
| Cancelled   | Dropped or no longer relevant            |

## Bugs

| ID    | Title                                                            | Priority | Status | Task File                                            |
| ----- | ---------------------------------------------------------------- | -------- | ------ | ---------------------------------------------------- |
| B-001 | IPC path validation gaps (open/download/conversion)               | Critical | Open   | [B-001-ipc-path-validation.md](B-001-ipc-path-validation.md) |
| B-002 | Cancel→retry race deletes retried download files                  | Critical | Done   | [B-002-cancel-retry-file-race.md](B-002-cancel-retry-file-race.md) |
| B-003 | Corrupt settings file silently bricks download queue              | High     | Done | [B-003-settings-validation.md](B-003-settings-validation.md) |
| B-004 | No child-process/history cleanup on app quit                      | High     | Done   | [B-004-app-quit-cleanup.md](B-004-app-quit-cleanup.md) |
| B-005 | Non-atomic JSON writes risk corrupting persisted stores           | High     | Done   | [B-005-atomic-json-writes.md](B-005-atomic-json-writes.md) |
| B-006 | Conversion output collisions overwrite files; partials left behind | High     | Done   | [B-006-conversion-output-handling.md](B-006-conversion-output-handling.md) |
| B-007 | Downloads snapshot overwrite race in renderer                     | Medium   | Done   | [B-007-downloads-snapshot-race.md](B-007-downloads-snapshot-race.md) |
| B-008 | Download URL scheme not restricted to http(s)                     | Medium   | Done   | [B-008-url-scheme-restriction.md](B-008-url-scheme-restriction.md) |
| B-009 | Destination detection uses unsanitized media title                | Medium   | Done   | [B-009-destination-title-sanitization.md](B-009-destination-title-sanitization.md) |
| B-010 | SettingsPage save failure destroys form UI                        | High     | Done   | [B-010-settings-form-save-error.md](B-010-settings-form-save-error.md) |
| B-011 | Concurrency setting accepts invalid values                        | Medium   | Done   | [B-011-concurrency-input-validation.md](B-011-concurrency-input-validation.md) |
| B-012 | Notification manager reads settings from disk per progress tick   | Low      | Done   | [B-012-notification-settings-cache.md](B-012-notification-settings-cache.md) |
| B-013 | Double-click starts duplicate conversions                         | Medium   | Done   | [B-013-duplicate-conversion-guard.md](B-013-duplicate-conversion-guard.md) |
| B-014 | Stale closure allows duplicate history deletes                    | Low      | Done   | [B-014-history-delete-stale-closure.md](B-014-history-delete-stale-closure.md) |
| B-015 | Relative timestamps never refresh                                 | Low      | Done   | [B-015-relative-time-refresh.md](B-015-relative-time-refresh.md) |
| B-017 | Downloads fail with generic NetworkError (stale yt-dlp, hidden detail) | Critical | Done | [B-017-ytdlp-error-reporting.md](B-017-ytdlp-error-reporting.md) |
| B-018 | Progress bar not showing (--print implies quiet mode)            | High     | Done   | [B-018-download-progress-suppressed.md](B-018-download-progress-suppressed.md) |
| B-016 | Renderer downloads state never reconciles (deletedIds, merge)     | Medium   | Done   | [B-016-downloads-state-reconciliation.md](B-016-downloads-state-reconciliation.md) |
| B-019 | Changing the download directory breaks file actions for existing downloads | High | Open | [B-019-download-directory-change-breaks-paths.md](B-019-download-directory-change-breaks-paths.md) |
| B-020 | Playlist run with no new entries leaves the Home card permanently active | Medium | Open | [B-020-playlist-all-skipped-stuck.md](B-020-playlist-all-skipped-stuck.md) |
| B-021 | Permanent inspection failures are auto-retried as transient       | Medium   | Open   | [B-021-permanent-inspection-failures-retried.md](B-021-permanent-inspection-failures-retried.md) |
| B-022 | Disk and permission failures are misclassified as network errors  | Medium   | Open   | [B-022-filesystem-errors-misclassified-as-network.md](B-022-filesystem-errors-misclassified-as-network.md) |
| B-023 | Destination-fallback filenames do not match yt-dlp sanitization   | Medium   | Open   | [B-023-destination-fallback-filename-sanitization.md](B-023-destination-fallback-filename-sanitization.md) |
| B-024 | Paused downloads are silently discarded on quit                   | Medium   | Open   | [B-024-paused-downloads-lost-on-quit.md](B-024-paused-downloads-lost-on-quit.md) |
| B-025 | Renderer reload loses in-progress state and allows duplicate downloads | Medium | Open | [B-025-renderer-reload-duplicate-downloads.md](B-025-renderer-reload-duplicate-downloads.md) |
| B-026 | Conversion output race can hang FFmpeg and delete another file    | High     | Open   | [B-026-conversion-output-race-and-overwrite-prompt.md](B-026-conversion-output-race-and-overwrite-prompt.md) |
| B-027 | Playlist aggregate counts include skipped entries and stale run totals | Medium | Open | [B-027-playlist-aggregate-counts-skipped-entries.md](B-027-playlist-aggregate-counts-skipped-entries.md) |
| B-028 | History snapshot merge can overwrite pending refreshes            | Low      | Open   | [B-028-history-snapshot-merge-regressions.md](B-028-history-snapshot-merge-regressions.md) |
| B-029 | Playlist skip check relies on stale completed records             | Low      | Open   | [B-029-playlist-skip-stale-completed-files.md](B-029-playlist-skip-stale-completed-files.md) |
| B-030 | Download and conversion dates are shown in UTC, not local time    | Low      | Open   | [B-030-utc-download-dates.md](B-030-utc-download-dates.md) |
| B-031 | Thumbnail fallback gaps on Home and stale error state             | Low      | Open   | [B-031-thumbnail-fallback-gaps.md](B-031-thumbnail-fallback-gaps.md) |
| B-032 | Inspection-history persistence has write races and never stores dedupe | Low | Open | [B-032-inspection-history-persistence-races.md](B-032-inspection-history-persistence-races.md) |
| B-033 | Download deletion removes conversion metadata before the download | Low      | Open   | [B-033-download-delete-conversion-metadata-order.md](B-033-download-delete-conversion-metadata-order.md) |
| B-034 | Create + start is not atomic; a failed start leaves an orphan queued job | Low | Open | [B-034-create-start-not-atomic.md](B-034-create-start-not-atomic.md) |
| B-035 | Nullable yt-dlp fields are not normalized                        | Low      | Open   | [B-035-ytdlp-nullable-fields.md](B-035-ytdlp-nullable-fields.md) |

## Security Hardening

| ID    | Title                                                     | Priority | Status | Task File                                              |
| ----- | --------------------------------------------------------- | -------- | ------ | ------------------------------------------------------ |
| S-001 | Validate URL scheme before `shell.openExternal`            | Low      | Done   | [S-001-open-external-scheme-check.md](S-001-open-external-scheme-check.md) |
| S-002 | Sanitize unknown error messages crossing IPC boundary      | Low      | Done   | [S-002-ipc-error-sanitization.md](S-002-ipc-error-sanitization.md) |
| S-003 | Settings update lets the renderer redefine the trusted download root | High | Open | [S-003-settings-update-download-root-trust.md](S-003-settings-update-download-root-trust.md) |
| S-004 | Harden navigation, Chromium sandbox, and CSP (ADR-007 follow-up) | High | Open | [S-004-navigation-sandbox-csp-hardening.md](S-004-navigation-sandbox-csp-hardening.md) |

## Refactoring

| ID    | Title                                                        | Priority | Status | Task File                                          |
| ----- | ------------------------------------------------------------ | -------- | ------ | -------------------------------------------------- |
| R-001 | Extract shared persistent-collection abstraction              | Medium   | Open   | [R-001-persistent-collection.md](R-001-persistent-collection.md) |
| R-002 | Extract job registry/scheduler from DownloadManager           | Medium   | Open   | [R-002-download-job-scheduler.md](R-002-download-job-scheduler.md) |
| R-003 | Create shared DownloadStateProvider for renderer              | Medium   | Done   | [R-003-download-state-provider.md](R-003-download-state-provider.md) |
| R-004 | Collapse duplicated action handlers and alert markup          | Low      | Done   | [R-004-renderer-handler-deduplication.md](R-004-renderer-handler-deduplication.md) |
| R-005 | Remove dead code (spawnProcess, FfmpegService.merge, isPathInside decision) | Low | Done | [R-005-remove-dead-code.md](R-005-remove-dead-code.md) |
| R-006 | Deduplicate main-process helper functions                     | Low      | Done   | [R-006-main-helper-deduplication.md](R-006-main-helper-deduplication.md) |
| R-007 | Type and API drift cleanup                                    | Low      | Open   | [R-007-type-api-drift.md](R-007-type-api-drift.md) |

## Enhancements

| ID    | Title                                                | Priority | Status | Task File                                        |
| ----- | ---------------------------------------------------- | -------- | ------ | ------------------------------------------------ |
| E-001 | Throttle download progress IPC broadcasts             | Medium   | Done   | [E-001-progress-throttling.md](E-001-progress-throttling.md) |
| E-002 | Add concurrency limit/queue for conversions           | Medium   | Done   | [E-002-conversion-concurrency.md](E-002-conversion-concurrency.md) |
| E-003 | Automatic retry for transient network failures        | Low      | Done   | [E-003-transient-retry.md](E-003-transient-retry.md) |
| E-004 | Parallelize and cache dependency checks               | Low      | Done   | [E-004-dependency-checks.md](E-004-dependency-checks.md) |
| E-005 | Process-tree kill and timeout enforcement             | Medium   | Done   | [E-005-process-kill-hardening.md](E-005-process-kill-hardening.md) |
| E-006 | Async file existence checks in list path              | Low      | Done   | [E-006-async-existence-checks.md](E-006-async-existence-checks.md) |
| E-007 | Accessibility improvements (progressbar, badges)      | Low      | Done   | [E-007-accessibility.md](E-007-accessibility.md) |
| E-008 | Bundle/detect a JS runtime for yt-dlp                 | Medium   | Open   | [E-008-ytdlp-js-runtime.md](E-008-ytdlp-js-runtime.md) |
| E-009 | Surface completed video conversions with open/location actions | Medium | Open | [E-009-surface-video-conversions.md](E-009-surface-video-conversions.md) |
| E-010 | Throttle conversion progress IPC broadcasts           | Low      | Open   | [E-010-throttle-conversion-progress.md](E-010-throttle-conversion-progress.md) |
| E-011 | Add a "Clear queue" action (FR-012 gap)               | Medium   | Open   | [E-011-clear-queue-action.md](E-011-clear-queue-action.md) |
| E-012 | Show the destination path for completed downloads (FR-013 gap) | Low | Open | [E-012-show-download-destination.md](E-012-show-download-destination.md) |
| E-013 | Allow WebM/VP9/Opus downloads                         | Medium   | Open   | [E-013-webm-format-support.md](E-013-webm-format-support.md) |
| E-014 | Bound download history growth                         | Low      | Open   | [E-014-download-history-retention.md](E-014-download-history-retention.md) |
| E-015 | Enforce a single application instance                 | Medium   | Open   | [E-015-single-instance-lock.md](E-015-single-instance-lock.md) |
| E-016 | Isolate and clean per-download temporary files        | Medium   | Open   | [E-016-isolate-download-temp-files.md](E-016-isolate-download-temp-files.md) |

## Features

| ID    | Title                                                | Priority | Status      | Task File                                        |
| ----- | ---------------------------------------------------- | -------- | ----------- | ------------------------------------------------ |
| F-001 | Playlist downloads (FR-020)                           | High     | In Review   | [F-001-playlist-downloads.md](F-001-playlist-downloads.md) |

> Note: the `feature/playlist-downloads` branch includes transient auto-retry with
> backoff, overlapping E-003 — dedupe when integrating.

## Suggested Order

Original analysis order:

1. B-001 (security trio — enforcement helper already exists)
2. B-002, B-004 (data-loss races and quit hygiene)
3. B-003, B-005 (persistence robustness)
4. B-010, B-011 (user-facing settings breakage)
5. B-007, B-016 + R-003 (renderer downloads state, one coherent effort)
6. E-001, E-002, E-005 (throughput and process hardening)
7. Remaining low-priority items

2026-12-03 deep-review order:

1. S-003, S-004 (close the renderer-controlled trust root and navigation/sandbox gaps)
2. B-026, B-024, B-019 (data safety, quit hygiene, and path access regressions)
3. B-021, B-022, B-023 (error classification and destination recovery correctness)
4. B-025, B-020, B-027 (renderer/playlist state consistency)
5. B-032, B-033, B-034, B-035, B-028–B-031 (lower-priority correctness fixes)
6. E-011, E-013, E-009, E-016 (user-facing feature and filesystem hygiene)
7. E-010, E-012, E-014, E-015, R-007 (polish and operational hardening)
