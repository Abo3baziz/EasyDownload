# Changelog

## 2026-12-05 (v1.6.1)

### Fixed

- Merged downloads start at 0% when the first stream is already complete, and keep advancing when yt-dlp omits the second stream's `Destination` line.

## 2026-12-05 (v1.6.0)

### Added

- Optional proxy configuration (FR-018): Settings now offers an enable switch, an HTTP/HTTPS/SOCKS proxy URL, optional username and password, and inline validation. The proxy applies to metadata inspection, playlist inspection, and downloads, and changes take effect on the next request without restarting the app.
- Layout direction preference with System / Left to right / Right to left choices in Settings. `System` follows the selected interface language; the choice is persisted with the other settings and applied as `dir` on the renderer root.
- Right-to-left mirroring for the sidebar, Now panel, download rows, format tables, History, Settings, dialogs, context menus, toasts, scrollbars, progress bars, and directional icons.
- Bidirectional isolation for mixed Arabic/Latin titles, playlist names, file names, paths, URLs, and hostnames, with full-value tooltips on truncated text.
- Language-locale formatting for dates, day labels, and relative times in History and download records.
- Full Arabic interface (FR-021): Settings now offers System / English / العربية, and the choice is persisted and applied without restarting. Renderer pages, shared components, dialogs, context menus, toasts, status labels, accessibility labels, validation messages, the native application menu, the About dialog, and notification titles use the selected language.
- Shared typed translation catalog: English is the source catalog and Arabic mirrors its keys, with key-parity and interpolation-placeholder tests. Backend diagnostics from yt-dlp, FFmpeg, and settings remain in their source language under localized error headings.
- The native application menu is rebuilt when the effective language changes, and dates and relative times follow the selected interface language.

### Changed

- Layout direction's `System` choice now follows the resolved interface language: Arabic is right-to-left and English is left-to-right, while the manual `Left to right` and `Right to left` choices still override it.

- Download history, conversion history, and inspection history now use the shared persistent-collection lifecycle for lazy loading and serialized writes. Manager APIs, rollback on failed saves, and the atomic JSON store are unchanged (R-001).
- Download job state and queue scheduling now live in `JobRegistry` and `QueueScheduler`; the Download Manager keeps its public behavior, and execution generation tokens stop a stale finalizer from releasing a newer attempt's slot (R-002).
- Quiet Desk layout rules now use logical CSS properties, so the same components render in both directions without a separate RTL stylesheet.

### Fixed

- Download percentages no longer move backward when yt-dlp revises an estimate. Video and audio transfers for merged formats share one progress range.

### Security

- Proxy credentials are added to yt-dlp as a single `--proxy` argument at execution time. They are not logged, and URL userinfo in yt-dlp error details is redacted before reaching the renderer.

### Documentation

- Documented the shared persistent-collection lifecycle in `docs/ARCHITECTURE.md`.
- Reconciled `docs/tasks/` with shipped work: B-001, B-019–B-035, E-009–E-016, S-003, S-004, R-007, and F-001 are now marked Done; R-001, R-002, and E-008 were linked to issues #62, #63, and #61.
- Clarified FR-018 and documented the settings and yt-dlp proxy integration.
- Documented the interface language and translation catalog, language-driven layout direction, RTL mirroring, and bidirectional text behavior in `docs/DESIGN.md`; updated the architecture, settings, notifications, and interface-language requirements, and the testing strategy.
- Marked R-001 (shared persistent-collection lifecycle) and R-002 (job registry and queue scheduler) Done after their pull requests merged.
- Finalized ADR-008: the future Chrome extension will use Chrome Native Messaging through a thin native host that relays to the running Electron main process over a user-scoped named pipe or Unix domain socket. The record defines origin and manifest restrictions, payload validation, not-running behavior, and the remaining trade-offs; implementation is tracked in issue #76 and remains outside the MVP.

## 2026-12-04 (v1.5.0)

### Added

- Dark theme with a persisted System / Light / Dark appearance preference in Settings. `System` follows the operating system, manual choices override it, and the native menu, dialogs, and window chrome follow the same setting.

### Changed

- Settings now starts with an Appearance panel; the remaining download and behaviour panels are unchanged.
- The renderer applies the theme through `data-theme`, with dark tokens for every surface, control, status, dialog, menu, toast, focus ring, and scrollbar.

### Documentation

- Documented the dark palette and theme behavior in `docs/DESIGN.md` and updated the settings requirement.

## 2026-12-04 (v1.4.0)

### Added

- New native application menu with File/View/Window/Help sections, section navigation, a new-download action, sidebar toggle, zoom/fullscreen roles, and an About dialog.
- Keyboard shortcuts for section navigation (`Ctrl+1…5`), new download (`Ctrl+N` / `Ctrl+L`), settings (`Ctrl+,`), and the sidebar (`Ctrl+B`).
- Accessible confirmation dialogs for removing a download record, clearing history, and clearing the queue; destructive actions identify what is removed and confirm that files stay on disk.
- Right-click context menus on download and history rows, toast feedback for removals and cleared lists, and a focus-managed `menu`/`dialog` experience.

### Changed

- Redesigned the renderer as the light-first Quiet Desk desktop workspace: Calm Blue tokens, bundled IBM Plex Sans and IBM Plex Sans Arabic, a collapsible 232px/60px sidebar, an Add download command area with a format table, list-based download rows with status rules, a wide-window Now panel, restyled History and Settings panels, and consistent empty/loading/error states.
- Download rows now show the source host, day/playlist grouping, contextual actions, metadata, conversions, and a state-aware progress bar that interpolates with `transform`; completed rows use a quiet green state and queued rows stay still.
- Removing downloads, clearing history, and clearing the queue now require confirmation. History deletion remains immediate because it only removes a link.
- The Home page title is now "Add download" to match the desktop workflow; existing labels and accessible names are preserved.

### Fixed

- Progress bars no longer animate `width`; they scale a compositor-friendly fill, pause indeterminate motion when the window is hidden, and honour reduced-motion preferences with a static unknown state.
- Focus is visible on every control, dialogs trap and restore focus, Escape closes menus/dialogs, and progress exposes `aria-valuenow` plus readable size/speed/ETA labels.

### Documentation

- Added `docs/DESIGN.md` and linked it from `AGENTS.md`; updated `PROJECT_PROGRESS.md`.

## 2026-12-03

### Added

- Queue section now has a Clear queue action that cancels queued downloads while leaving active and paused downloads running (E-011).
- Completed download metadata now shows the destination location (E-012).
- WebM/VP9/AV1 video and Opus/Vorbis audio formats are now listed and downloadable; video-only merges choose compatible audio and a WebM, MP4, or Matroska container, and the playlist Audio preset can select Opus (E-013).
- Every download now writes partials, fragments, and merge inputs to a dedicated per-job temp directory that is cleaned on completion, failure, cancellation (including queued jobs), deletion, startup prune, and quit; paused jobs mark the directory for retention across restarts until they are retried or deleted (E-016).
- Download history keeps the newest 500 terminal non-playlist records; terminal playlist rows and older records referenced by conversion history are retained so aggregates and converted-file metadata stay consistent (documented soft bound), and pruned records are broadcast so lists/counts update (E-014).
- The Settings page now shows yt-dlp/FFmpeg availability and detected versions from the existing dependency API (R-007, FR-019).
- Home audio-format ordering now uses tbr/file-size/format-id fallbacks when bit rates are missing, matching merge and playlist selection (E-013 follow-up).

### Changed

- Completed video conversions are now shown and persisted like audio extractions, with open-file/location actions (E-009).
- Conversion progress IPC broadcasts are throttled to one update per conversion every 200 ms; terminal transitions are always sent (E-010).
- Retry delays now expose the attempt number in their type and tests, the unused `FileManager.isPathInside` helper is removed in favor of `isPathWithin`, and concurrency bounds come from the shared `DEFAULT_SETTINGS` constants (R-007).

### Fixed

- Windows cancellation now force-kills the whole yt-dlp process tree before the wrapper exits, so the PyInstaller child stops downloading and temp cleanup can succeed (E-016).
- Download and converted-audio dates use the local calendar date instead of UTC (B-030).
- Home media/playlist thumbnails now use the shared fallback, and a changed thumbnail source retries after an image error (B-031).
- Inspection-history writes are serialized, and load-time legacy dedupe is persisted (B-032).

### Security

- Enabled the Chromium sandbox, restricted top-level navigation/redirects to the app renderer, denied webview attachment and web permissions, and tightened the CSP (S-004).
- Enforced a single application instance; second launches focus the existing window instead of writing the same user-data stores concurrently (E-015).

### Fixed

- The renderer can no longer change the download directory through `settings:update`; the directory is selected through the native dialog, canonicalized, and saved in the main process (S-003).
- File actions and conversions keep working for downloads created before a download-directory change; the path guard now accepts main-recorded historical roots (B-019).
- Path validation rejects relative paths and symlink escapes outside trusted roots.
- Permanent inspection failures (unavailable, private, geo-restricted, bot check) are no longer retried four times; only genuine transient network failures are retried (B-021).
- Disk/permission failures are reported as `FilesystemError` instead of `NetworkError` and are not auto-retried (B-022).
- Destination recovery now matches yt-dlp's full-width filename sanitization and falls back to a unique `[mediaId] [formatId]` suffix match (B-023).
- Nullable yt-dlp metadata (`duration`, `fps`, playlist entries) is normalized instead of rendering `00:00`/`null` or crashing on null entries (B-035).
- Paused downloads are persisted as cancelled on quit instead of disappearing; pending transient-retry timers are cleared (B-024).
- Inspection-history snapshots no longer revert a refresh received during initial load, and entries deleted during load are not resurrected (B-028).
- Download deletion removes the record before linked conversion metadata, so a failed removal cannot lose conversion history (B-033).
- Download creation and start are one IPC operation; a failed start now rolls back the created queued record (B-034).
- An all-skipped playlist run no longer leaves the Home card stuck active with the Download button hidden (B-020).
- The Home page now restores in-progress download/playlist state from the download snapshot after a renderer reload, and the manager rejects duplicate active jobs (B-025).
- Playlist aggregates use the latest run, count skipped entries as completed, show the skipped count, and keep re-run totals consistent (B-027).
- Playlist starts prune missing completed files first, so entries whose files disappeared are downloaded again; pruned records are broadcast to the renderer (B-029).
- Conversion output paths are reserved across queued jobs, FFmpeg writes to a unique temp file, and publication never overwrites an existing file; a collision or external file can no longer hang FFmpeg or delete another conversion's output (B-026).

## 2026-08-26 (v1.3.1)

### Fixed

- Playlist video counter in the Queue section now counts videos completed outside the queue view and stays live as entries finish, instead of freezing at "0 of N".
- Playlist entries split by interleaved downloads are grouped into a single playlist group again instead of showing duplicate counters.

## 2026-08-26 (v1.3.0)

### Added

- Playlist downloads (FR-020): playlist inspection, fan-out downloads serialized per playlist, aggregate and per-entry progress, and playlist-level cancel.
- Transient download failures auto-retry with escalating backoff; a retry indicator is shown in the UI.
- Conversions now run through a concurrency-limited queue with a visible Queued state.
- Accessibility: progressbar semantics on progress tracks, human-friendly status labels, and a Go to Downloads action on the started notice.

### Fixed

- Renderer-supplied paths are now validated against the download directory before file open, download creation, and conversion start.
- Downloads no longer stall silently when a corrupted settings file yields an invalid concurrency limit; persisted settings are schema-validated per field.
- Persisted stores are written atomically with backup recovery instead of direct overwrites.
- Cancelling or quitting the app now terminates yt-dlp/ffmpeg process trees (with hard-kill escalation) and flushes history.
- Download progress is visible again: `--print` quiet mode was suppressing all progress output (`--progress` added).
- yt-dlp failures surface their real error detail instead of a generic message; stale formats get dedicated guidance.
- Conversion output collisions no longer overwrite existing files; partial outputs are cleaned up on failure or cancel.
- Settings form keeps edits visible when a save fails; concurrency input is validated and clamped.
- History deletion is idempotent under rapid clicks; relative timestamps refresh automatically.

### Changed

- Media URLs are restricted to http(s) at the IPC boundary for both inspection and downloads.
- Download progress IPC broadcasts are throttled to one update per download every 200 ms; settings are cached in memory.
- Dependency checks run in parallel and cache successful results; list-path pruning uses async filesystem access.
- Unknown internal errors no longer leak raw messages to the renderer; external URL opening is restricted to http(s).
## 2026-08-16

### Changed

- Playlist entries now download one at a time per playlist instead of filling every concurrency slot: the scheduler serializes entries sharing the same `playlistId` (at most one active per playlist), so a playlist queues its videos and downloads them sequentially. This prevents bursts of parallel requests to the same host, which triggered YouTube rate-limiting (HTTP 403) and failed/frozen downloads. Entries from different playlists, and ordinary single downloads, still share the configured concurrency limit normally.

## 2026-08-25

### Changed

- The application icon now uses the dark logo: the `icon:generate` script input was switched from `resources/logo.png` to `Logo-dark.png` (square 1024ط£â€”1024 source at the repository root), and the `build/icons` set (Windows `.ico`, macOS `.icns`, Linux PNG set) was regenerated from it.

### Documentation

- Added `docs/PORTFOLIO.md`, a project case study covering the problem, solution, architecture, key features, engineering decisions, security model, testing, and deployment, written for portfolio use.

## 2026-08-16

### Changed

- Downloads that fail with a transient network/rate-limit error (HTTP 403/429/5xx, too many requests, connection resets/timeouts, "unable to download video data") are now retried automatically up to four times with escalating backoff (2s, 4s, 8s, 16s) before being marked failed. This makes playlist fan-out resilient to YouTube throttling concurrent requests. Download-phase retries reuse the already-resolved media options (no re-inspection); permanent failures (video unavailable, geo-restricted, private, bot checks) are never retried. Retries reuse the same download id, respect the concurrency limit and cancellation, carry a `retryCount` on the record so the UI can show a "Retrying (n)" indicator while the bar is stalled at 0%, and clear their state on completion, cancellation, deletion, or manual retry.

## 2026-08-16

### Added

- Playlist downloads (FR-020): inspecting a URL that yt-dlp identifies as a playlist now returns the playlist (title, thumbnail, website, entry count) instead of only its first video. The Home page shows a playlist card with quality presets (Best, 1080p, 720p, 480p, 360p, Audio) and a "Download playlist" action. The Download Manager fans each entry out into an ordinary tagged download job (playlist id/title/index/count plus the selected preset) saved into a sanitized `<playlist title> [<playlist id>]` subfolder of the download directory, so the queue, concurrency limit, history, retry, per-video file actions, pause, and cancel all apply per entry. The concrete format is resolved per entry at download time from the preset (format IDs vary per video), entries without a matching format fail individually, and other entries continue. Entries already downloaded or duplicated within the playlist are skipped and reported. A playlist-level Cancel stops all its active entries, playlist downloads skip per-entry desktop notifications, and the Downloads page groups playlist entries under a header with an aggregate "X of Y videos completed" indicator and a playlist-level Cancel action.

## 2026-08-16

### Fixed

- Some completed downloads were missing Open file, Open File Location, and Convert actions because their final file path was not captured. The yt-dlp service now requests `--print after_move:filepath` and treats the bare absolute path printed on stdout as the authoritative destination, keeping the parsed `Destination:`/`Merger` lines as fallbacks. On completion the manager also derives the destination from known template parts when capture failed (verified against the filesystem), and on history load it backfills completed records with missing paths by matching a unique file in the download directory.

## 2026-08-15

### Fixed

- Concurrent downloads no longer fail when a second download is started while the first is still being scheduled: `create` no longer enqueues the job (only `start`/`resume`/`retry` do), so a pending scheduler pass can never pick up a not-yet-started download and move it to `inspecting` before `start()` runs أ¢â‚¬â€‌ previously this surfaced as `Cannot start a download in state "inspecting"` for the second download. Regression test added.
- Downloads, Completed, Cancelled, and Failed sections now group downloads by local calendar day with the same `Today`, `Yesterday`, and readable-date headers used by inspection History. Items and day groups remain newest first; Queue stays as a flat active-work list.

### Added

- Terminal download entries now have an individual Delete action. Completed, failed, and cancelled records are removed from persisted history without deleting the downloaded or converted files; linked conversion metadata is removed for completed downloads.

## 2026-08-14

### Added

- Concurrent downloads (FR-012, FR-016): the Download Manager now enforces the configured concurrency limit instead of the hardcoded single-slot scheduler. The manager reads the persisted `concurrencyLimit` setting (1أ¢â‚¬â€œ10) via a new `getConcurrencyLimit` option wired from the settings service, starts up to that many downloads simultaneously, and never exceeds the limit. Each job occupies one slot for its full lifecycle; when a download completes, fails, cancels, or pauses, its slot is released and the next queued download starts automatically. Retrying a failed or cancelled download re-enters the queue and respects the limit, pausing frees the slot (resume re-queues), and starting the same download twice cannot create a second process (status guards, queue re-entry guards, and an active-execution guard that defers a re-queued job until its previous process has fully exited). Cancellation cleanup no longer clobbers a download that was retried while its old process was still exiting, and per-download state, processes, progress events, and cleanup remain fully isolated across concurrent jobs.

## 2026-08-14

### Changed

- Inspection history is now a rolling 30-day window: entries older than 30 days are automatically pruned whenever the history store is loaded (app start / History section load) or a new URL is added, removing the oldest entries first. Pruning is persisted to `inspection-history.json` (with rollback and an inline error when persistence fails) and broadcast through the `inspectionHistory:deleted` event so open windows drop expired entries immediately; entries inside the window, day-based grouping, and all download/conversion state are unaffected.

## 2026-08-14

### Changed

- Inspection history is now unique per URL: re-inspecting an already-listed URL refreshes that single entry (new `Inspected ط¢آ· <time>` timestamp, updated thumbnail) and moves it back to the top instead of creating a duplicate entry. URLs are compared with the existing `normalizeUrl` helper, legacy duplicate records in `inspection-history.json` are pruned to the newest one on load, and history entries are still only created for inspections that succeeded (failed inspections never reach the history manager).

## 2026-08-14

### Added

- Per-entry actions in the History section: every inspection-history entry now has an **Inspect** button and a **Delete** button (each with an icon, accessible label, and tooltip). **Inspect** loads the entry's URL back into the Home page inspection workflow (the URL input is restored and, when the Home page's in-memory inspection cache still holds it, the metadata and formats reappear as if the URL had just been inspected). **Delete** removes only that entry: the History UI updates immediately (optimistic removal with rollback on failure), the deletion is persisted via a new `inspectionHistory:delete` IPC channel (`InspectionHistoryManager.remove`), and a new `inspectionHistory:deleted` event keeps every open window in sync. The existing newest-to-oldest ordering, day-based grouping, thumbnails, timestamps, and offline persistence are unchanged; delete failures surface as an inline alert without touching other entries or active downloads.

### Changed

- Replaced the top navigation bar and the Downloads page section selector with a single centralized collapsible sidebar. The sidebar contains Home, a nested Download Sections group (Downloads, Queue, Completed, Cancelled, Failed) with live count badges, History, and Settings. Download Sections has its own expand/collapse behavior with a chevron indicator; collapsing the group never navigates away from the current download section, and the active section is preserved. A dedicated Show/Hide Sidebar button collapses the sidebar to an icon-only rail with smooth transitions; the content area reflows automatically, and the Download Sections group stays distinguishable via a chevron indicator when only icons are shown. The Downloads page now renders the section selected in the sidebar (each status filter + an all-downloads overview with the Clear history action) instead of navigation cards. A shared `useDownloads` hook feeds both the sidebar badges and the Downloads page from the same `download:list`/`download:state` stream, so counts update automatically without resetting active downloads, queue, history, or status.
- Connected the sidebar History section to the persistent inspection history: the History section (previously an empty placeholder) now lists previously inspected URLs with the same day-grouped, offline-persisted, live-updating behavior, replacing the History section previously embedded on the Home page.

## 2026-08-13

### Added

- Home page inspection history: a new History section (originally on the Home page, later moved into the dedicated sidebar History section) shows the URLs previously inspected. Each successful inspection creates a persistent entry (URL, thumbnail reference, `INSPECTED` operation, absolute timestamp) recorded by a new Inspection History Manager main-process service and stored offline in `inspection-history.json` (reusing the existing `createJsonStore<T>` helper). Entries are sorted newest first, grouped by the user's local calendar day (`Today`, `Yesterday`, or a readable date), and each shows a truncated URL with a full-URL tooltip, the inspection thumbnail (with a `No thumbnail` fallback when missing or offline), and an `Inspected ط¢آ· <relative time>` indicator. Re-inspecting a URL adds a new entry at the top. A renderer `HistoryStateProvider` loads history on startup and subscribes to a new `inspectionHistory:state` event so new entries appear automatically without restarting; persistence failures are logged and never block the inspection result.

## 2026-08-13

### Added

- Prevent duplicate downloads: starting a download for a video and format that has already been completed no longer creates a second job; the Download Manager rejects it and the Home page notifies the user that the video was already downloaded in that format. Different formats of the same video are still allowed, and re-downloading after a failed or cancelled attempt (or after the previous file was deleted) remains possible.

## 2026-08-13

### Fixed

- Ghost downloads for the same video at different qualities: the yt-dlp output template now embeds the selected format id (`%(title)s [%(id)s] [<format>].%(ext)s`), so each download of the same video gets its own output file instead of colliding on `Title [id].mp4`. Downloads keep their unique id-based identity; the fix removes the ambiguous file/path association that made two same-video downloads appear as a ghost/duplicate entry.

## 2026-08-13

### Changed

- Removed WebM as a supported format: WebM video and audio formats are no longer offered as download options (filtered from the inspected format list), the "WebM video (VP9)" conversion option, the `vp9` video codec (type, zod schema, and FFmpeg argument map), and the `.webm` output-extension mapping were removed. Download formats are now the non-WebM formats reported by yt-dlp; video conversion is MP4 (H.264/HEVC) or MKV; audio extraction (MP3/AAC/Opus/FLAC) is unchanged. WebM references that reflect real yt-dlp inspection output or download fixtures are retained.

## 2026-08-13

### Added

- Download file location and existence tracking: the Download Manager now prunes completed downloads whose persisted file path no longer exists on disk whenever the download list is loaded or refreshed (including after an app restart). The full path remains the source of truth on each record, checks run entirely in the main process via `existsSync`, the pruned result is re-persisted to download history, and legacy completed records without a stored path are kept because they cannot be verified.

## 2026-08-13

### Added

- Downloads page navigation sections: the Downloads page now acts as a section selector with navigation cards (Completed, Queue, Cancelled, Failed) showing live download counts. Clicking a card opens a dedicated full-page view for that status (filtered by the existing status model, reusing the same download item card), with a "أ¢â€ ع¯ Downloads" button back to the selector. Empty section pages show an appropriate empty message, and counts update automatically when statuses change.

## 2026-08-13

### Added

- Open File Location action for completed downloads and converted audio items on the Downloads page. The action uses the persisted file path (`Download.destination` / `Conversion.output`) via a new `file:open-location` IPC channel, verifies the file exists before opening, and opens the OS file manager with the file selected (`shell.showItemInFolder`). Missing or invalid paths fail gracefully with a `FilesystemError` instead of crashing.

## 2026-08-13

### Fixed

- Cancelled download retries now clear stale cancellation and pause markers and recreate per-attempt yt-dlp options, so retry immediately starts a fresh download instead of stalling.

## 2026-08-13

### Added

- Pause, resume, and cancel controls for active downloads. Controls use explicit preload and IPC APIs, target the existing download ID, preserve progress and partial files for yt-dlp `--continue` resume, suppress late progress after cancellation, and keep cancelled jobs terminal with best-effort temporary-file cleanup.

## 2026-08-12

### Infrastructure

- GitHub Actions release workflow (`.github/workflows/release.yml`): when a semantic version tag (e.g. `v0.1.0`) is pushed, a `windows-latest` job checks out the repo, sets up Node.js 22 with npm dependency caching, installs dependencies from the lockfile (`npm ci`), verifies the tag matches the `package.json` version (failing with a clear message otherwise, since the installer version comes from `package.json`), runs typecheck and tests, packages the Windows x64 installer via the existing `npm run dist:win` script, verifies the installer exists, and creates a normal (non-draft, non-prerelease) GitHub Release with auto-generated release notes, uploading only the `EasyDownload Setup <version>.exe` installer. The workflow uses the repository `GITHUB_TOKEN` with `contents: write` permissions; no secrets are required. The design keeps the packaging step isolated so macOS/Linux can be added later.

## 2026-08-12

### Fixed

- Non-ASCII download paths on Windows: yt-dlp writes its streaming output (including the `[download] Destination:` path line) in the Windows ANSI code page rather than UTF-8, so videos with Arabic (or other non-ASCII) titles recorded a garbled destination path that no longer matched the real file and "Open file" failed. yt-dlp is now invoked with `--encoding utf-8` so its output is always UTF-8, and the Process Manager decodes streamed output with a `StringDecoder` so multi-byte characters split across chunks are not corrupted.

## 2026-08-12

### Added

- Converted audio persistence: completed audio extractions (MP3/AAC/Opus/FLAC) are now persisted to a new `conversions.json` file alongside download history, so they survive navigation, renderer reload, and app restart. The Conversion Manager lazy-loads and saves only completed `extractAudio` records (failed, cancelled, and video conversions are not persisted), captures the output file size on completion, and clears them through the existing `history:clear` flow. The Downloads page loads persisted conversions on mount and renders them inline under their source download with thumbnail, title, duration, format, file size, date, and an "Open audio file" action.
- New `conversion:list` IPC channel and renderer `listConversions` API.
- Reusable `createJsonStore<T>` persistence helper in the main process; the History Manager now delegates its load/save logic to it.
- Source metadata (title, thumbnail, duration) is passed from the Downloads page when starting an audio extraction, so persisted converted-audio records display correctly.

## 2026-08-12

### Added

- Downloaded video metadata and thumbnail persistence: the Download Manager now captures the video's thumbnail, duration, and selected-format metadata (resolution, extension, video/audio codecs, FPS) from the inspection result and stores them on the download record, so they are persisted to `history.json` with the terminal record. The Downloads page renders the persisted thumbnail (with a fallback box and graceful handling of load failures) and a metadata section (duration, resolution, format, codecs, FPS, download date) for completed downloads; legacy records without metadata render with fallbacks and remain fully functional.
- New `formatDate` shared helper that formats download timestamps as `YYYY-MM-DD`.

## 2026-08-12

### Added

- Download button state on the Home page: clicking Download immediately changes the format button to a disabled `Downloading` state that persists across page navigation, prevents duplicate download requests on rapid clicks, disables only the format whose download is in progress, and restores to `Download` when the download completes or fails. Download state is tracked per `(url, formatId)` in the existing `HomeStateProvider` via the download update stream.

## 2026-08-12

### Added

- Home page state persistence: Home page state now lives in a renderer-level `HomeStateProvider` context mounted above the tab navigation, so the entered URL and inspection results survive navigating Home أ¢â€ â€™ Downloads أ¢â€ â€™ Home and Home أ¢â€ â€™ Settings أ¢â€ â€™ Home without re-inspecting the URL.
- A new `Clear` button clears the current URL input and the active inspection view without deleting the cached inspection result; re-entering the same URL restores the previous metadata and formats, while entering a different URL never displays stale data.
- Inspection results are cached per normalized URL (`Record<normalizedUrl, MediaInfo>`), so switching between previously inspected URLs restores each result; results are always associated with the URL that produced them.
- New `normalizeUrl` helper in `src/shared/utils/url.ts` (trim + `new URL(...).toString()` normalization of host/scheme case and root trailing slash) defines consistent URL comparison. Unit, renderer, and navigation tests added.

## 2026-08-11

### Added

- Media conversion feature: a new Conversion Manager runs post-download conversions through the FFmpeg Service (convert to MP4/MKV, or extract MP3/AAC/Opus/FLAC audio), deriving an output path next to the source (never overwriting it), verifying the source exists, and broadcasting `conversion:state` events with normalized progress. New `conversion:start` / `conversion:cancel` IPC channels and preload APIs; the Downloads page shows per-download conversion controls with progress, cancel, and open-converted-file actions. Unit and renderer tests added; verified end-to-end against the bundled FFmpeg binary.

## 2026-08-11

### Documentation

- Added architecture decision records for the remaining significant decisions: ADR-003 (Electron as the desktop framework), ADR-004 (local-first architecture), ADR-005 (yt-dlp integration), ADR-006 (FFmpeg integration), ADR-007 (Electron security model), and ADR-008 (Chrome extension integration, marked Proposed pending the communication-mechanism decision). The ADR README now includes an index of all records, and `docs/ARCHITECTURE.md` section 39 lists the recorded ADRs.

## 2026-08-11

### Added

- Dedicated FFmpeg Service: reusable FFmpeg abstraction with `merge`, `convert`, and `extractAudio` operations. Safe argument arrays (never shell strings), structured codec options, `-progress pipe:1` parsing into normalized progress, cancellation support, and mapped application errors (`FilesystemError`/`ProcessingError`/`DependencyError`). Wired into the main process service graph; the download workflow continues to use yt-dlp's built-in merging (ADR-002). Unit tests cover argument construction, progress parsing, error mapping, and operation lifecycle.

## 2026-08-11

### Added

- Desktop notifications (FR-015): new Notification Manager in the main process observes the Download Manager update stream and, when notifications are enabled in settings, shows OS notifications for download completion and failure (using the media title, file name, or URL, and the mapped error message on failure). Notification behavior is isolated from the core download workflow: the Download Manager is unaware of notifications and notification failures are swallowed. The existing `notificationsEnabled` setting and Settings page checkbox control the feature.

## 2026-08-11

### Added

- Application icon set: `electron-icon-builder` and `sharp` dev dependencies with an `icon:generate` script that turns a square 1024ط£â€”1024 source PNG (`resources/logo.png`) into `build/icons/` (Windows `.ico`, macOS `.icns`, and a Linux PNG set); electron-builder config points `win`/`mac`/`linux` at the generated icons, and the main window uses the icon in development. A `scripts/extract-ico-png.mjs` helper extracts the largest embedded PNG from an ICO source and upscales it to the required 1024ط£â€”1024 source. Verified end-to-end with an unpacked Windows build (`EasyDownload.exe` carries the icon).

## 2026-08-11

### Added

- Download history persistence (FR-013): new History Manager persists terminal downloads (completed/failed/cancelled) as JSON in the user data directory; the Download Manager lazy-loads history into the job list, persists terminal records after each terminal state transition, captures the final file size of completed downloads via an injected `statFile` callback, and retries history-loaded downloads by reconstructing the configuration (format ID and directory) from the persisted record.
- New `history:clear` IPC channel and renderer `clearHistory` API; the Downloads page shows a Clear history button when terminal records exist and displays file name and size for completed downloads.
- Shared `Download` model extended with `formatId` and `fileSize`; unit and renderer tests added for persistence, file size display, retry-from-history, and clear history.

### Changed

- `docs/ARCHITECTURE.md` service list updated with History Manager; Download Storage section documents download history persistence; preload and IPC example lists updated with `clearHistory` / `history:clear`.
- App renamed to **EasyDownload**: package `name` and lockfile updated to `easydownload`, electron-builder `productName` set to `EasyDownload` and `appId` to `com.easydownload.app`, main window title and renderer HTML `<title>` updated, Home page heading and doc titles (`ARCHITECTURE`, `REQUIREMENTS`, `TESTING`) updated accordingly.

## 2026-08-11

### Added

- Download execution (FR-005, FR-006, FR-007, FR-008, FR-012): Download Manager lifecycle with a single-concurrent-download queue, cancellation with temporary file cleanup, and retry using the original configuration.
- yt-dlp download integration: streaming process support with line emission (`startStreaming`), `--newline` progress parsing into normalized progress data (percent, size, speed, ETA), download phase detection, destination capture, and mapped download errors.
- Download progress UI: Downloads page shows live progress bars with size, speed, and ETA, plus per-download Cancel, Retry, and Open file actions; Home page starts downloads for a selected format into the configured directory.
- New `download:retry` IPC channel and renderer `retryDownload` API; consolidated progress/state reporting into a single `download:state` event.
- FFmpeg audio merging for video-only formats: the Download Manager detects formats without audio during inspection and requests `-f <id>+bestaudio` with a merge container; downloads fail early with a clear `DependencyError` when FFmpeg is unavailable; the final merged file path is captured from yt-dlp output.
- Build-time FFmpeg bundling: `scripts/download-ffmpeg.mjs` downloads the platform-specific FFmpeg binary (decompressed from gzip) into `resources/bin/`; runtime resolver `resolveFfmpegBinary` locates the bundled binary in packaged and dev builds with PATH fallback; the yt-dlp service passes the bundled FFmpeg directory via `--ffmpeg-location` (ADR-002).

### Changed

- Download Manager responsibilities and concurrency notes remain per `docs/ARCHITECTURE.md`; example IPC channel list updated with `download:retry`.
- `docs/ARCHITECTURE.md` FFmpeg and Dependency Management sections note that FFmpeg is bundled at build time and passed to yt-dlp via `--ffmpeg-location`; ADR index updated for ADR-002.
- `download:yt-dlp` packaging flow extended with `download:ffmpeg` across the `dist:<platform>` scripts.

### Fixed

- FFmpeg availability check used `--version`, which FFmpeg treats as an error (exit code 8, output on stderr), so the bundled FFmpeg was always reported as unavailable and audio merging failed with a `DependencyError`. The check now uses `-version`, matching how yt-dlp is checked with `--version`; dependency manager unit tests added.

## 2026-08-10

### Added

- Initial project documentation: `AGENTS.md`, `docs/REQUIREMENTS.md`, and `docs/ARCHITECTURE.md`.
- Functional requirements FR-012 through FR-019 covering download queue, history, retry, notifications, settings, filename collision handling, proxy configuration, and dependency updates.
- `docs/TESTING.md` defining the testing strategy.
- `docs/ADR/README.md` defining the ADR process and template.
- `PROJECT_PROGRESS.md` as the current-state progress log.
- `CHANGELOG.md` recording meaningful project history.
- Electron application skeleton with main/preload/renderer architecture, validated IPC layer, and main process services (Media Service, Download Manager, Process Manager, File Manager, Dependency Manager, Settings Manager).
- Renderer shell with Home, Downloads, and Settings pages exposing the controlled preload API.
- Test suite: unit, integration, and renderer tests using Vitest and React Testing Library.
- yt-dlp-based media inspection: dedicated yt-dlp service (safe argument construction, output parsing, error mapping), normalization into the application media model, and shared formatting utilities.
- Home page media display with thumbnail, metadata, and understandable format labels (FR-002, FR-003, FR-004).
- Build-time yt-dlp bundling: `scripts/download-ytdlp.mjs` downloads the platform-specific standalone binary into `resources/bin/`; runtime resolver (`resolveYtDlpBinary`) locates the bundled binary in packaged and dev builds with PATH fallback; electron-builder packaging config with `extraResources` (ADR-001).

### Changed

- Requirement priorities (P1/P2) updated to reference the new functional requirements.
- `AGENTS.md` documentation index expanded; Download Manager responsibilities and concurrency notes updated in `docs/ARCHITECTURE.md`.
- macOS signing and notarization consideration added to `docs/REQUIREMENTS.md`.
- Project progress documentation restructured: `PROJECT_PROGRESS.md` now captures only the current project state; historical changes moved to `CHANGELOG.md`.

### Fixed

- Corrected the requirements document filename to `docs/REQUIREMENTS.md` and reconciled all references.

### Infrastructure

- Initialized the git repository with a `main` branch.
- Added build and development tooling: electron-vite (vite 7), TypeScript, and Vitest with project scripts for typecheck, test, and build.
- Added electron-builder for packaging and `download:yt-dlp` / `dist:<platform>` npm scripts; added `docs/ADR/001-build-time-yt-dlp-bundling.md`.
