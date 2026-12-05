# Architecture — EasyDownload

## 1. Purpose

This document defines the technical architecture of the EasyDownload desktop application.

It describes:

* Application structure.
* Electron process boundaries.
* Renderer/Main/Preload responsibilities.
* IPC communication.
* Download lifecycle.
* yt-dlp integration.
* FFmpeg integration.
* Filesystem interaction.
* Dependency management.
* Error handling.
* Security boundaries.
* Cross-platform considerations.
* Future Chrome extension integration.

This document defines **how the application is built**.

Product behavior and feature requirements are defined in:

```text
docs/REQUIREMENTS.md
```

---

# 2. Architecture Goals

The architecture should prioritize:

1. Local-first processing.
2. Clear separation between UI and privileged operations.
3. Secure Electron architecture.
4. Isolated yt-dlp integration.
5. Isolated FFmpeg integration.
6. Reliable process management.
7. Responsive UI during downloads.
8. Cross-platform compatibility.
9. Extensibility for future browser integration.
10. Maintainability and testability.
11. Minimal infrastructure requirements.

---

# 3. High-Level Architecture

The application is a desktop application built with Electron.

```mermaid
flowchart TB
    User[User]

    subgraph Electron["Electron Application"]
        Renderer[Renderer Process<br/>React + TypeScript]
        Preload[Preload Script]
        Main[Main Process]

        IPC[Secure IPC API]

        DownloadManager[Download Manager]
        MediaService[Media Service]
        ProcessManager[Process Manager]
        FileManager[File Manager]
        DependencyManager[Dependency Manager]

        YTDLP[yt-dlp]
        FFmpeg[FFmpeg]
        FileSystem[Local File System]
    end

    User --> Renderer

    Renderer <--> IPC
    IPC <--> Preload
    Preload <--> Main

    Main --> DownloadManager
    Main --> MediaService
    Main --> FileManager
    Main --> DependencyManager

    DownloadManager --> ProcessManager
    MediaService --> ProcessManager

    ProcessManager --> YTDLP
    ProcessManager --> FFmpeg

    FileManager --> FileSystem
    YTDLP --> FileSystem
    FFmpeg --> FileSystem
```

---

# 4. Core Architecture Principle

The application follows a **privileged-core + unprivileged-UI** model.

```mermaid
flowchart TD
    Renderer["Renderer"] -->|"controlled IPC"| Preload["Preload"]
    Preload --> Main["Main Process"]
    Main --> S["Services"]
    Main --> PM["Process Management"]
    Main --> FS["Filesystem"]
    Main --> OS["Native APIs"]
```

The renderer must never directly access privileged operating-system functionality.

---

# 5. Electron Process Architecture

Electron provides three primary layers in this application:

```mermaid
flowchart TD
    subgraph R["Renderer Process"]
        direction TB
        R1["React + TypeScript"]
        R2["UI / State / Presentation"]
    end
    subgraph P["Preload"]
        P1["Controlled Renderer API"]
    end
    subgraph M["Main Process"]
        M1["Application / Native Services"]
    end
    R -->|"IPC"| P
    P -->|"IPC"| M
```

---

# 6. Renderer Process

## Responsibilities

The renderer is responsible for:

* React UI.
* User interaction.
* Application screens.
* Client-side UI state.
* Download display.
* Media metadata presentation.
* Format selection UI.
* Progress visualization.
* Error presentation.
* Application settings UI.

## Restrictions

The renderer must not:

* Spawn operating-system processes.
* Execute yt-dlp.
* Execute FFmpeg.
* Access the filesystem directly.
* Use Node.js filesystem APIs.
* Use unrestricted Electron APIs.
* Construct shell commands.

The renderer communicates with the main process exclusively through the exposed preload API.

### Interface language

The persisted `language` preference (`system`, `en`, `ar`) is resolved to an effective language with the shared `resolveLanguage` helper. `system` uses Arabic when the first operating-system language is Arabic and English otherwise. `PreferencesProvider` exposes the resolved language, direction, locale, and translator to the component tree, applies `lang` and `dir` to the document root, and re-renders immediately when the preference changes.

The translation catalog lives in `src/shared/i18n/`. `en.ts` is the source of truth and defines the `TranslationKey` union; `ar.ts` is typed as a complete record of the same keys. A test enforces key parity and identical interpolation placeholders. Renderer copy, accessibility labels, dialogs, toasts, status labels, and validation messages use the catalog. Backend messages produced by yt-dlp, FFmpeg, and the settings manager are displayed unchanged under a localized error heading.

The main process uses the same catalog for the native application menu, its About dialog, and notification titles. The menu template is rebuilt on a language change, and the effective language is resolved from the persisted preference plus `app.getPreferredSystemLanguages()`.

---

# 7. Preload Layer

The preload script acts as a security boundary between the renderer and Electron's privileged APIs.

Conceptually:

```mermaid
flowchart TD
    A["React"] --> B["window.mediaDownloader"]
    B --> C["Preload"]
    C --> D["IPC"]
    D --> E["Main"]
```

The preload layer should expose a minimal and explicit API.

Example:

```text
window.mediaDownloader.inspectUrl()
window.mediaDownloader.startDownload()
window.mediaDownloader.downloadPlaylist()
window.mediaDownloader.cancelPlaylist()
window.mediaDownloader.cancelDownload()
window.mediaDownloader.selectDownloadDirectory()
window.mediaDownloader.openFile()
window.mediaDownloader.openDirectory()
window.mediaDownloader.clearHistory()
window.mediaDownloader.onDownloadProgress()
window.mediaDownloader.startConversion()
window.mediaDownloader.onConversionStateChange()
window.mediaDownloader.listInspectionHistory()
window.mediaDownloader.deleteInspectionHistoryEntry()
window.mediaDownloader.onInspectionHistoryChange()
window.mediaDownloader.onInspectionHistoryDeleted()
```

The exact API is subject to implementation.

The preload layer must not expose:

```text
ipcRenderer
shell
fs
child_process
process
require
```

directly to the renderer.

---

# 8. Main Process

The Electron main process is the privileged application layer.

It is responsible for:

* Application lifecycle.
* Browser window creation.
* IPC handlers.
* Native dialogs.
* Filesystem operations.
* Child process management.
* yt-dlp execution.
* FFmpeg execution.
* Download management.
* Dependency management.
* Opening files/directories.
* Application-level configuration.

The main process should delegate functionality to dedicated services rather than becoming a large monolithic module.

---

# 9. Application Services

The main process should contain separate services with clear responsibilities.

Suggested conceptual structure:

```mermaid
flowchart TD
    Main["Main Process"] --> DM["Download Manager"]
    Main --> MS["Media Service"]
    Main --> PM["Process Manager"]
    Main --> FM["File Manager"]
    Main --> DEP["Dependency Manager"]
    Main --> SET["Settings Manager"]
    Main --> HIST["History Manager"]
    Main --> IHIST["Inspection History Manager"]
    Main --> NM["Notification Manager"]
    Main --> FF["FFmpeg Service"]
    Main --> CM["Conversion Manager"]
```

The Notification Manager owns desktop notifications (FR-015). It observes the Download Manager's update stream and, when notifications are enabled in settings, surfaces download completion and failure to the user. Notification titles follow the resolved interface language (FR-021); the media title, file name, URL, and error message are shown unchanged. Notification behavior is isolated from the core download workflow: the Download Manager is unaware of notifications, and notification failures are swallowed so they never affect downloads.

The Inspection History Manager records every successful URL inspection as a persistent, offline-available history entry (URL, thumbnail reference, operation, absolute timestamp) using the shared JSON store (`inspection-history.json` in the user data directory). History keeps at most one entry per normalized URL (`normalizeUrl`): re-inspecting an existing URL refreshes that entry (new timestamp, updated thumbnail) instead of creating a duplicate, and legacy duplicate records are pruned to the newest one when loading. History is a rolling 30-day window: entries older than 30 days are pruned automatically whenever the store is loaded (app start, History section load) or a new entry is added, so the oldest entries are removed first as newer ones arrive; pruning is persisted (with the same rollback-and-report behavior on failure) and broadcast through the deletion event so open windows drop expired entries immediately. It lazy-loads persisted entries, saves new entries before surfacing them, and broadcasts each new or refreshed entry over IPC so the sidebar History section updates live without an app restart. Entries can be removed individually by id: the manager deletes the entry, persists the remaining list (rolling back and reporting failure if persistence fails), and broadcasts a deletion event so open windows drop the entry immediately. Persistence failures are logged and never break the inspection flow, and a missing or remote thumbnail never prevents an entry from being stored.

The Settings Manager owns the download directory. The renderer cannot write it through the general settings update: a dedicated IPC channel opens the native directory dialog, canonicalizes the chosen path (absolute, existing, directory), and saves it in the main process. This keeps the path guard's trusted root out of renderer control. The same manager persists the notification, concurrency, theme, interface language, layout direction, and proxy preferences; theme changes are mirrored to Electron's `nativeTheme.themeSource` so native chrome matches the renderer. The renderer applies the resolved language and direction as `lang` and `dir` on the document root. A settings update also notifies the main process, which rebuilds the native application menu when the effective language changes.

Proxy preferences (FR-018) are an optional block with an enable flag, URL, and username/password. The zod schema restricts URLs to HTTP, HTTPS, SOCKS4, SOCKS4A, SOCKS5, and SOCKS5H, rejects credentials embedded in the URL, and requires a username when a password is set. Persisted proxy values are sanitized like every other settings field: an invalid stored value falls back to a disabled proxy. The renderer submits the block through `settings:update`; the main process converts it to a resolved proxy only at execution time, so starting, changing, or disabling the proxy affects the next inspection or download without a restart. The proxy URL, including authentication, is passed to yt-dlp as a single `--proxy` argument; it is never logged, and URL userinfo is redacted from yt-dlp error details before they reach the renderer.

The path guard validates renderer-supplied paths against the current download directory plus directories recorded by the Download Manager and Conversion Manager (historical download folders and conversion outputs). Paths are resolved canonically, relative paths are rejected, and symlink escapes outside a trusted root are rejected.

The FFmpeg Service wraps the FFmpeg executable for merge, convert, and audio-extraction operations. See section 13.

The Conversion Manager runs post-download conversions (convert / audio extraction) on completed files using the FFmpeg Service, tracking per-operation progress and state and broadcasting updates over IPC. See section 13.

---

# 10. Download Manager

The Download Manager is responsible for the lifecycle of downloads.

Responsibilities:

* Create download jobs.
* Maintain the download queue.
* Track download state.
* Start downloads.
* Cancel downloads.
* Pause and resume downloads.
* Retry failed or cancelled downloads.
* Track progress.
* Handle completion.
* Handle failure.
* Record download history.
* Capture the final downloaded file path deterministically, even when the process output changes.
* Coordinate yt-dlp and FFmpeg.
* Notify the renderer about state changes.

The Download Manager also owns **playlist downloads** (FR-020). A playlist is not a separate download entity: `downloadPlaylist` enumerates the playlist entries through the yt-dlp service (`--flat-playlist` inspection), then fans each entry out into an ordinary `Download` job tagged with optional `playlistId`, `playlistTitle`, `playlistRunId`, `playlistIndex`, `playlistCount`, and `playlistSkipped` fields plus a quality `preset`. The run id keeps aggregates from different re-runs separate. Entries skipped because they were already downloaded count as completed in the UI; entries skipped because they are active elsewhere are reported separately as in progress and excluded from the run total. Because format IDs vary per video, playlist jobs do not carry a concrete format ID at creation; when a job executes, it re-inspects its entry, resolves the concrete format from the preset via `resolvePlaylistFormat`, and stores it on the record so retries reuse it. Entries are saved into a sanitized subfolder `<playlist title> [<playlist id>]` of the configured download directory, and each record's `directory` is that subfolder, so file actions, conversions, path repair, and pruning work unchanged. Entries already completed (by normalized URL) or duplicated within the playlist are skipped and reported in the result. Each entry remains an independent job: failures mark only that entry, the queue and concurrency limit apply normally, and `cancelPlaylist` cancels all non-terminal jobs sharing the playlist id. Playlist-tagged downloads do not trigger individual desktop notifications.

The Download Manager is split into two internal modules with explicit ownership. `job-registry.ts` owns the job records, their download configurations, resolved media options and metadata, process handles, pause/cancel/shutdown requests, and transient-retry state. `queue-scheduler.ts` is the only owner of the pending queue, active job ids, execution promises, concurrency-limit resolution, per-playlist serialization, and execution generation tokens. The Download Manager coordinates them, emits state changes, persists history, and exposes the public download API.

The final file path is captured through yt-dlp's `--print after_move:filepath` output (a bare absolute path printed on stdout after post-processing), with the `[download] Destination:` and `[Merger]` output lines kept as fallbacks for paused and cancelled downloads. When a completed download still has no captured path, the manager derives it from the known output template parts (directory, title, media id, format id, extension) and stores it only after verifying the file exists. On history load, completed records missing a path are backfilled by scanning their download directory for a uniquely matching file, so file actions (Open file, Open File Location, conversions) remain available for records created before these safeguards.

Formats are no longer restricted to MP4/M4A: WebM/VP9/AV1 video and Opus/Vorbis audio are listed and downloadable. For a video-only selection the manager picks a compatible audio stream and merge container: WebM video pairs with WebM/Opus audio in a WebM container, MP4 video pairs with M4A/AAC audio in MP4, and mixed codecs or containers use Matroska. The playlist **Audio** preset prefers the highest-bitrate audio-only stream, including Opus/WebM.

Transient download and inspection failures (HTTP 403/429/5xx, rate limiting, connection resets/timeouts) are retried automatically up to four times with escalating backoff (2s, 4s, 8s, 16s) before a download is marked failed. The download is re-queued under the same id and, for download-phase failures, resumes from the already-resolved media options without re-inspecting; permanent failures (video unavailable, geo-restricted, private, bot checks) are never auto-retried. While a retry is pending or in progress the record carries a `retryCount` so the UI can show a "Retrying" indicator instead of a frozen progress bar; it clears on completion, cancellation, deletion, or manual retry. Retries respect the concurrency limit and can still be cancelled.

Example lifecycle:

```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> Inspecting
    Inspecting --> Ready
    Inspecting --> Failed

    Ready --> Downloading
    Downloading --> Processing
    Downloading --> Paused
    Processing --> Paused
    Paused --> Downloading
    Downloading --> Completed
    Downloading --> Failed
    Downloading --> Cancelled

    Processing --> Completed
    Processing --> Failed

    Completed --> [*]
    Failed --> [*]
    Cancelled --> [*]
```

---

# 11. Media Service

The Media Service provides media inspection functionality.

Responsibilities:

* Validate media URL.
* Invoke yt-dlp metadata extraction.
* Parse yt-dlp output.
* Normalize metadata.
* Normalize available formats.
* Detect whether an inspection is a single video or a playlist.
* Return structured data to the application.

`inspectUrl` returns a discriminated union: `{ kind: 'video', media: MediaInfo }` when yt-dlp reports a single video, or `{ kind: 'playlist', playlist: PlaylistInfo }` when it reports a playlist (`_type === 'playlist'` or an `entries` array). `PlaylistInfo` contains the playlist id, title, thumbnail, website, and a normalized list of `PlaylistEntry` records (id, title, url, optional duration/thumbnail).

Conceptual flow:

```mermaid
flowchart TD
    A["URL"] --> B["Validation"]
    B --> C["yt-dlp Inspection"]
    C --> D["Raw Metadata"]
    D --> E["Parser / Normalizer"]
    E --> F["Application Media Model"]
    F --> G["Renderer"]
```

The renderer should never parse raw yt-dlp output.

---

# 12. yt-dlp Integration

yt-dlp should be isolated behind a dedicated adapter/service.

The rest of the application should not depend directly on yt-dlp's command-line syntax.

Conceptually:

```mermaid
flowchart TD
    A["Download Manager"] --> B["yt-dlp Service"]
    B --> C["Process Manager"]
    C --> D["yt-dlp executable"]
```

The yt-dlp service is responsible for:

* Building safe arguments.
* Executing yt-dlp.
* Parsing output.
* Reporting progress.
* Reporting errors.
* Cancelling execution.
* Stopping execution for pause while preserving yt-dlp partial files for continuation.
* Returning structured results.

Single-video inspection runs with `--dump-json --no-playlist --skip-download`. The Media Service's initial inspection and playlist enumeration run with `--dump-single-json --flat-playlist --skip-download` (no `--no-playlist`), producing a single JSON object: a playlist with `_type: 'playlist'` and an `entries` array when the URL is a playlist, or an ordinary video object (with formats) when it is not. Entry formats are resolved later at download time.

When a proxy is enabled, the Media Service and Download Manager pass the current resolved proxy to the yt-dlp service. The service adds `--proxy <url>` to single-video inspection, playlist inspection, and download arguments. Credentials are supplied through the separate settings fields and percent-encoded into the proxy URL only when the argument is built; invalid or disabled proxy values produce no argument. yt-dlp proxy connection failures are mapped to `NetworkError` with guidance to check Settings, and any URL userinfo in yt-dlp error output is replaced with `[redacted]` before the error detail is exposed.

---

# 13. FFmpeg Integration

FFmpeg should also be isolated behind a dedicated service.

Conceptually:

```mermaid
flowchart TD
    A["Download Manager"] --> B["FFmpeg Service"]
    B --> C["Process Manager"]
    C --> D["FFmpeg executable"]
```

FFmpeg may be required for operations such as:

* Merging separate video/audio streams.
* Format conversion.
* Audio extraction.
* Post-processing.

The application should not assume that every download requires FFmpeg.

The FFmpeg Service provides a reusable abstraction over the FFmpeg executable with three operations:

* `merge` — combine a video and an audio stream into one file (`-c copy`).
* `convert` — remux or transcode a file to another container/codec.
* `extractAudio` — strip video and encode audio to a requested codec.

The service builds safe argument arrays (never shell strings), runs FFmpeg through the Process Manager with `-progress` output parsed into normalized progress, supports cancellation, and maps failures to application errors. Media codecs are expressed as a small structured set of options rather than raw codec argument strings.

The Conversion Manager runs post-download conversions through the FFmpeg Service. It accepts a source file and a structured operation (`convert` with a video codec, or `extractAudio` with an audio codec), derives an output path next to the source (never overwriting the input), and reports `conversion:state` events with normalized progress so the renderer never touches raw FFmpeg output. Output paths are reserved across queued/running jobs; FFmpeg writes to a unique temp file and the manager publishes it without overwriting an existing file, so collisions neither prompt FFmpeg nor delete another job's output. It verifies the source exists before running and maps FFmpeg failures to application errors.

For the MVP, audio merging for downloads is delegated to yt-dlp's built-in post-processing: when the selected format is video-only, the Download Manager requests `-f <video-id>+<compatible-audio-id>` (plus a compatible merge container) and yt-dlp invokes FFmpeg. FFmpeg is bundled with the application at build time and located at runtime by a binary resolver; the yt-dlp service passes the bundled binary's directory via `--ffmpeg-location`, falling back to FFmpeg from PATH when no bundled binary is present (see ADR-002). The download workflow continues to use yt-dlp's built-in merging, while the Conversion Manager provides the direct conversion/audio-extraction feature on completed files.

---

# 14. Process Manager

The Process Manager provides a common abstraction for running external executables.

Responsibilities:

* Spawn processes.
* Pass arguments safely.
* Capture stdout.
* Capture stderr.
* Track process state.
* Handle exit codes.
* Terminate processes.
* Handle child-process cleanup. On Windows the Process Manager force-kills the whole process tree
  (`taskkill /T /F`) before the parent exits, because bundled yt-dlp is a PyInstaller wrapper whose
  real downloader runs in a child process that would otherwise survive a parent-only kill.

Conceptual interface:

```mermaid
flowchart TD
    PM["ProcessManager"] --> S["spawn()"]
    PM --> STDOUT["stdout"]
    PM --> STDERR["stderr"]
    PM --> EXIT["exit"]
    PM --> K["kill()"]
    PM --> D["dispose()"]
```

The Process Manager must never execute user-provided strings as shell commands.

Prefer:

```text
executable + argument array
```

over:

```text
shell command string
```

---

# 15. Filesystem Architecture

Filesystem operations should be centralized through a File Manager.

```mermaid
flowchart TD
    R["Renderer"] -->|"IPC"| FM["File Manager"]
    FM --> OS["Operating System"]
```

The File Manager is responsible for:

* Selecting directories.
* Resolving application paths.
* Managing temporary files.
* Opening files.
* Opening directories.
* Validating output paths.
* Cleaning temporary files.

The renderer must not directly access filesystem APIs.

---

# 16. Download Storage

Downloads should be stored on the user's local filesystem.

Conceptually:

```mermaid
flowchart TD
    A["Application"] --> B["Temporary Files"]
    A --> C["User-selected Download Directory"]
```

The application should distinguish between:

```text
Temporary processing files
```

and:

```text
Final user files
```

Temporary files should be cleaned after:

* Successful processing.
* Cancellation.
* Failure where cleanup is safe.

Each download runs yt-dlp with a dedicated temporary directory under
`<userData>/download-temp/<job-id>-<hash>` (`--paths temp:`), while the final file is written to the
user's download directory (`--paths home:` with a relative output template). Partials, fragments, and merge
inputs therefore never appear next to the final file. The directory is removed on completion,
failure, cancellation (including queued jobs), history deletion, and quit. A paused job persists
`tempRetained` on its record so its directory survives shutdown; startup pruning keeps only those
marked directories, and Retry clears the marker. A startup prune removes every other leftover
directory, including completed/failed leftovers from a failed deletion attempt.

## Persistent Collection Lifecycle

Download history, completed conversions, and inspection history are JSON-backed collections that share `createPersistentCollection<T>` (`src/main/services/persistence/persistent-collection.ts`). The helper owns the lifecycle each manager used to implement separately:

* Loads the store once on first access and shares the pending load between concurrent callers.
* Serializes writes so an older snapshot cannot overwrite a newer one; each write takes its snapshot when it starts.
* Applies one failure policy: load failures are logged and remembered but do not block the manager, and save failures are logged and returned as `false` so callers can roll back their mutation.
* Serializes mutations where rollback must happen before the next mutation takes its snapshot (inspection history).

`createJsonStore<T>` remains the storage layer: it reads the JSON file, falls back to its backup, and writes atomically. Without a store, the helper performs no I/O and every save succeeds. Conversion history still reports a `FilesystemError` from `getLinkedInputs` when its store could not be loaded, because linked downloads cannot be identified in that state.

## Download History Persistence

Terminal downloads (completed, failed, cancelled) are persisted locally by a History Manager as a JSON file (`history.json`) in the application's user data directory, mirroring the Settings Manager pattern. The Download Manager:

* Lazy-loads persisted history into the job list on first access.
* Persists terminal downloads after each terminal state transition.
* Bounds persisted ad-hoc history to the newest `MAX_TERMINAL_HISTORY` (500) terminal non-playlist records by `updatedAt`. All terminal playlist entries are retained so run aggregates stay accurate, and older records referenced by conversion history are retained so converted-file metadata stays consistent; the cap is therefore a documented soft bound. Active records are never pruned. Pruned records are removed from memory, their retained temp directory is cleaned, and they are broadcast through `download:deleted`.
* Exposes `remove(id)` for completed, failed, and cancelled records; removal is persisted with rollback on failure and broadcasts the removed record to all renderer windows.
* Removes linked conversion history metadata when a completed download is deleted, while leaving the source and converted files on disk.
* Exposes `clearQueue()` to cancel all queued downloads in one operation, leaving active and paused downloads untouched (the cancellations are persisted once at the end).
* Exposes `clearHistory()` to remove only terminal records.
* Captures the final file size of completed downloads for display.
* Retries history-loaded downloads by reconstructing the download configuration from the persisted record (format ID and directory).
* On quit, converts queued, paused, and active downloads to `cancelled` and persists them; paused partial files are kept so Retry can resume them.
* Creates and starts downloads as one IPC operation; if starting fails, the new record is cancelled and removed instead of being left queued.

The renderer never reads or writes the history file directly; it uses the `history:clear`, `download:clear-queue`, and `download:delete` IPC channels. Active, queued, and paused downloads cannot be deleted. Deletion removes the download record first and then its linked conversion metadata, so a failed download-record write cannot lose conversion history.

---

# 17. Dependency Management

The application depends on:

```text
yt-dlp
FFmpeg
```

The architecture should support application-managed versions of these dependencies.

Conceptually:

```mermaid
flowchart TD
    A["Application"] --> B["Dependency Manager"]
    B --> C["yt-dlp"]
    B --> D["FFmpeg"]
```

The Dependency Manager should be responsible for:

* Detecting availability.
* Determining versions.
* Locating executables.
* Selecting the correct platform binary.
* Reporting missing dependencies.

yt-dlp and FFmpeg are bundled with the application at build time and located at runtime by binary resolvers; see ADR-001 and ADR-002 for the distribution decisions. The bundled FFmpeg directory is passed to yt-dlp via `--ffmpeg-location` so post-processing uses the bundled binary. The Settings page calls `dependencies:get` and shows each dependency's availability and detected version.

Future versions may support automatic dependency updates.

---

# 18. Cross-Platform Architecture

The application targets:

```text
Windows
macOS
Linux
```

The core application architecture should remain platform-independent.

Platform-specific functionality should be isolated.

Examples:

```mermaid
flowchart TD
    P["platform/"] --> W["windows"]
    P --> M["macos"]
    P --> L["linux"]
```

The exact directory structure is an implementation decision.

The application must not hardcode platform-specific paths such as:

```text
C:\Downloads
```

Instead, use Electron/Node platform-aware APIs.

---

# 19. IPC Architecture

IPC is the primary communication mechanism between the renderer and main process.

Conceptually:

```mermaid
flowchart LR
    R["Renderer"] -->|"request"| PL["Preload"]
    PL -->|"IPC"| M["Main"]
    M --> S["Service"]
    S -->|"response/event"| R
```

---

# 20. IPC Principles

IPC channels must:

1. Have a single clear responsibility.
2. Validate incoming data.
3. Return structured results.
4. Avoid exposing privileged APIs.
5. Avoid generic command execution.
6. Avoid passing raw internal objects unnecessarily.

Example conceptual channels:

```text
media:inspect
download:create
download:start
download:cancel
download:delete
download:retry
download:get
download:list
download:clear-queue
download:deleted
playlist:download
playlist:cancel
history:clear
inspectionHistory:list
inspectionHistory:delete
inspectionHistory:state
inspectionHistory:deleted
settings:select-download-directory
file:open
file:open-directory
conversion:start
conversion:cancel
```

Exact channel names may change during implementation.

---

# 21. Download Progress Communication

Download progress originates from yt-dlp or FFmpeg.

The flow should be:

```mermaid
sequenceDiagram
    participant UI as Renderer
    participant Main as Electron Main
    participant DM as Download Manager
    participant YT as yt-dlp
    participant FS as File System

    UI->>Main: Start Download
    Main->>DM: Create Download Job
    DM->>YT: Start Process

    loop Download
        YT->>DM: Progress
        DM->>Main: Progress Event
        Main->>UI: IPC Progress Event
        UI->>UI: Update Progress
    end

    YT->>FS: Write Media
    YT->>DM: Process Complete
    DM->>Main: Completed
    Main->>UI: IPC Completed Event
```

The renderer should receive normalized progress data rather than raw yt-dlp output.

For video-only formats, yt-dlp reports separate 0–100% runs for video and audio. The yt-dlp service maps them to the first and second halves of the download. If the first stream is already complete when progress starts, the remaining stream uses the full range. The Download Manager keeps each job's reported percentage from decreasing when yt-dlp revises an estimate; a new retry clears that percentage before it starts.

---

# 22. Media Inspection Flow

```mermaid
sequenceDiagram
    participant User
    participant UI as Renderer
    participant Main as Main Process
    participant Media as Media Service
    participant YT as yt-dlp

    User->>UI: Enter URL
    UI->>Main: inspectUrl(url)
    Main->>Media: Inspect URL
    Media->>YT: Execute inspection
    YT-->>Media: Metadata + formats
    Media-->>Main: Normalized Media
    Main-->>UI: Media result
    UI-->>User: Display media
```

On a successful inspection, the main process also records an entry through the Inspection History Manager (URL, thumbnail reference, `INSPECTED` operation, absolute timestamp) and broadcasts it so the sidebar History section can update live. History recording never prevents the inspection result from being returned.

The inspection result is the video/playlist union described in section 11; the Home page renders the single-video card for `kind: 'video'` and a playlist card (title, thumbnail, entry count, quality presets, Download playlist action) for `kind: 'playlist'`. Playlist downloads are initiated through the `playlist:download` IPC channel rather than the per-video `download:create`/`download:start` flow.

---

# 23. Download Flow

```mermaid
sequenceDiagram
    participant UI as Renderer
    participant Main as Main Process
    participant DM as Download Manager
    participant YT as yt-dlp
    participant FF as FFmpeg
    participant FS as File System

    UI->>Main: startDownload(config)
    Main->>DM: Create job
    DM->>YT: Start yt-dlp

    YT-->>DM: Download progress
    DM-->>Main: Progress event
    Main-->>UI: Progress event

    alt FFmpeg required
        YT->>FF: Post-process
        FF-->>DM: Processing progress
    end

    YT-->>DM: Complete
    DM->>FS: Finalize file
    DM-->>Main: Completed
    Main-->>UI: Completed event
```

---

# 24. Error Handling Architecture

Errors should be handled at the layer where they originate and converted into application-level errors before reaching the renderer.

Conceptually:

```mermaid
flowchart TD
    A["yt-dlp error"] --> B["Process Manager"]
    B --> C["yt-dlp Service"]
    C --> D["Download Manager"]
    D --> E["IPC Error"]
    E --> F["Renderer"]
    F --> G["User-friendly message"]
```

The renderer should not receive unnecessary raw stack traces or internal process details.

yt-dlp failures are classified once, close to the process boundary. Filesystem and disk/permission errors take precedence over network wording; permanent media failures (unavailable, private, geo-restricted, bot check) are non-retryable, while genuine rate-limit/connection/timeout failures remain `NetworkError` and may be retried. The Download Manager only auto-retries the transient classification.

---

# 25. Error Categories

The application should distinguish between errors such as:

```text
ValidationError
UnsupportedMediaError
DependencyError
ProcessError
NetworkError
FilesystemError
DownloadError
ProcessingError
CancellationError
UnknownError
```

The exact error model should be defined during implementation.

---

# 26. Security Architecture

Electron security is a core architectural requirement.

The application should use:

```text
contextIsolation: true
nodeIntegration: false
```

The renderer communicates with privileged code through the preload bridge.

```mermaid
flowchart LR
    Renderer["Renderer<br/>Untrusted UI"]
    Preload["Preload<br/>Controlled Bridge"]
    Main["Main Process<br/>Privileged"]
    OS["Operating System"]

    Renderer -->|Allowed API| Preload
    Preload -->|Validated IPC| Main
    Main -->|Privileged Operations| OS
```

The renderer must never receive unrestricted access to:

* Node.js.
* Filesystem.
* Child processes.
* Shell commands.
* Electron internals.

---

# 27. Command Execution Security

External commands must be executed using safe argument passing.

Preferred:

```text
executable
arguments[]
```

Avoid:

```text
shell command constructed from strings
```

User-controlled values must never be inserted into shell commands without appropriate handling.

This applies to:

* URLs.
* Format IDs.
* Filenames.
* Output paths.
* User settings.

---

# 28. Future Chrome Extension Architecture

The Chrome extension is not part of the MVP. ADR-008 selects Chrome Native Messaging as the extension-to-desktop transport; the desktop application remains the download engine.

Target architecture:

```mermaid
flowchart LR
    Browser["Chrome Browser"]
    Extension["Chrome Extension"]
    Host["Native Messaging Host"]
    IPC["User-scoped Local IPC"]
    Main["Electron Main Process"]
    DM["Download Manager"]
    YT["yt-dlp"]

    Browser --> Extension
    Extension -->|"nativeMessaging"| Host
    Host -->|"named pipe / Unix socket"| IPC
    IPC --> Main
    Main --> DM
    DM --> YT
```

The extension acts as a **discovery and control layer**, not the download engine. The native host is a relay only: it does not inspect media, download files, or run external tools.

Responsibilities:

### Chrome Extension

* Detect potentially downloadable media on a user action.
* Present detected media to the user.
* Send the selected URL and metadata to the native host.
* Show structured errors from the host or app.

### Native Messaging Host

* Run from a native messaging manifest that the desktop app installer registers, limited to the extension ID.
* Validate the origin argument passed by Chrome.
* Relay versioned JSON requests between the extension and the running app over local IPC.
* Exit when Chrome closes the channel.
* Never download, inspect, launch the app, or access user files.

### Electron

* Own the user-scoped local IPC endpoint (named pipe on Windows, Unix domain socket on macOS/Linux).
* Validate protocol version and payloads with the existing zod schemas.
* Rate-limit extension requests.
* Receive requests.
* Validate URLs.
* Inspect media.
* Manage downloads.
* Execute yt-dlp.
* Execute FFmpeg.
* Manage local files.

---

# 29. Future Extension Communication

Chrome Native Messaging is the selected transport (ADR-008). Chrome launches the native host when the extension opens a channel; the host relays requests to the Electron main process over a user-scoped local IPC endpoint.

Communication path:

```text
Chrome Extension
       |
       | nativeMessaging (stdio, versioned JSON)
       v
Native Messaging Host
       |
       | named pipe (Windows) / Unix domain socket (macOS, Linux)
       v
Electron Main Process
       |
       v
Download Manager / Media Service
```

Rules:

* The native messaging manifest lists only the extension ID in `allowed_origins`, and the host rejects any other origin.
* The local IPC endpoint is restricted to the current user; there is no TCP listener and no public API.
* Messages are versioned, typed JSON with a size cap, validated at the main-process boundary with the existing zod schemas. The app never accepts commands or filesystem paths from the extension.
* The protocol is request/response (`ping`, `handoff`) and the app rate-limits requests.
* If the app is not running, the host returns a structured error and the extension prompts the user to start the app. The host never launches the app automatically.
* The host exits when Chrome closes the channel.
* The extension uses minimal permissions (`nativeMessaging` plus `activeTab`/`scripting` or host access as needed) and does not scan every resource aggressively.
* The design must continue to satisfy the constraints in EXT-002 and EXT-003: local-only communication, verified requests, no unrestricted command execution, no unrestricted filesystem access, and no public internet API requirement.

Implementation is future work outside the MVP.

---

# 30. Suggested Project Structure

The exact structure may evolve, but the project should maintain clear boundaries.

Conceptual structure:

```mermaid
flowchart TD
    SRC["src/"] --> MAIN["main/"]
    MAIN --> MT["main.ts"]
    MAIN --> IPC["ipc/"]
    MAIN --> SERVICES["services/"]
    SERVICES --> DL["download/"]
    SERVICES --> MED["media/"]
    SERVICES --> PROC["process/"]
    SERVICES --> FS["filesystem/"]
    SERVICES --> DEP["dependencies/"]
    MAIN --> PLAT["platform/"]
    MAIN --> UTILS["utils/"]
    SRC --> PRELOAD["preload/"]
    PRELOAD --> PLT["preload.ts"]
    PRELOAD --> API["api/"]
    SRC --> RENDERER["renderer/"]
    RENDERER --> COMP["components/"]
    RENDERER --> FEAT["features/"]
    RENDERER --> PAGES["pages/"]
    RENDERER --> HOOKS["hooks/"]
    RENDERER --> STATE["state/"]
    RENDERER --> RSVCS["services/"]
    RENDERER --> TYPES["types/"]
    SRC --> SHARED["shared/"]
    SHARED --> STYPES["types/"]
    SHARED --> SCHEMAS["schemas/"]
    SHARED --> CONST["constants/"]
    SHARED --> I18N["i18n/"]
```

The exact directory names are implementation details.

---

# 31. Shared Types

Types shared between renderer and main process should live in a shared layer.

Examples:

```text
MediaInfo
MediaFormat
Download
DownloadProgress
DownloadStatus
DownloadOptions
DownloadError
```

This prevents duplicated contracts between the renderer and main process.

---

# 32. Data Flow Rules

The following dependency direction should be maintained:

```mermaid
flowchart TD
    A["Renderer"] --> B["Preload API"]
    B --> C["IPC"]
    C --> D["Main"]
    D --> E["Application Services"]
    E --> F["External Tools / OS"]
```

Avoid reverse dependencies such as:

```text
Service → React component
```

or:

```text
yt-dlp service → renderer implementation
```

Services should remain independent of the UI.

---

# 33. State Management

The renderer may maintain UI state for:

* Current media.
* Selected format.
* Current download state.
* Download progress.
* UI preferences.

The main process remains the source of truth for privileged operations and active external processes.

For active downloads:

```mermaid
flowchart TD
    A["Main Process"] --> B["Download Manager"]
    B --> C["Download State"]
    C --> D["Renderer Events"]
    D --> E["UI State"]
```

The renderer should not assume that a local UI state change means the underlying process succeeded.

---

# 34. Concurrency

The application supports multiple downloads running concurrently.

The Download Manager treats downloads as independent jobs.

Conceptually:

```mermaid
flowchart TD
    DM["Download Manager"] --> A["Job A - yt-dlp"]
    DM --> B["Job B - yt-dlp"]
    DM --> C["Job C - yt-dlp"]
```

The Download Manager's queue scheduler enforces a configurable concurrency limit (FR-016): at most `concurrencyLimit` downloads run at the same time, and the limit is never exceeded. Each active job occupies one concurrency slot for its whole execution (inspection, download, and post-processing); when a job reaches a terminal state (completed, failed, cancelled) or pauses, its slot is released and the next queued job starts automatically. Queued, paused, failed, and cancelled downloads never occupy a slot. Every execution receives a generation token, and its slot is released only while that generation is current, so a stale finalizer cannot free a slot owned by a newer attempt for the same job.

The limit is read from the settings via a `getConcurrencyLimit` option provided to the queue scheduler (defaulting to 1 when absent); it is re-read each time the queue is drained, so a settings change applies as soon as the next slot needs to be filled. The renderer does not enforce the limit — the scheduler centralizes all concurrency and queue management.

Playlist entries are additionally **serialized per playlist**: at most one entry of a given playlist runs at any time, regardless of the global concurrency limit, so a playlist downloads its videos one at a time from the queue. Starting a playlist while another entry of the same playlist is non-terminal is rejected, and a duplicate video+format active job is rejected, so renderer reloads cannot create duplicate work. This avoids bursts of parallel requests to the same host (e.g. YouTube rate-limiting concurrent downloads). Entries from different playlists, and non-playlist downloads, still share the global concurrency slots normally.

Queue management (FR-012) is handled by the Download Manager through the queue scheduler, which is the only module that mutates the queue and active ids. Starting the same download twice never creates a second process: `start` only accepts queued downloads, queue re-entry is guarded, and a job is never re-executed while its previous process is still exiting.

---

# 35. Temporary Files

Temporary files must be associated with the relevant download job.

Example:

```mermaid
flowchart TD
    DJ["Download Job"] --> TD["temp directory"]
    DJ --> IM["intermediate media"]
    DJ --> FM["final media"]
```

Cleanup must occur when appropriate.

The application must avoid leaving large temporary media files indefinitely.

---

# 36. Logging

The application should have structured logging for important application events.

Useful events include:

* Application startup.
* Dependency detection.
* Media inspection.
* Download creation.
* Download start.
* Download progress where appropriate.
* Download completion.
* Download failure.
* Process termination.
* FFmpeg processing.
* Unexpected errors.

Logs must not expose sensitive information unnecessarily.

Examples of potentially sensitive values include:

* User filesystem paths.
* Private URLs.
* Authentication tokens.
* Cookies.
* Credentials.

---

# 37. Testing Architecture

Testing should follow the application boundaries.

### Unit Tests

Test:

* URL validation.
* Format normalization.
* yt-dlp output parsing.
* Progress parsing.
* Download state transitions.
* Error mapping.
* Path validation.

### Integration Tests

Test:

* yt-dlp integration.
* FFmpeg integration.
* Process Manager.
* Download Manager.
* Filesystem behavior.

### Renderer Tests

Test:

* Components.
* User interactions.
* State transitions.
* Error display.

### End-to-End Tests

Test critical user workflows such as:

```mermaid
flowchart LR
    A["Enter URL"] --> B["Inspect"]
    B --> C["Select format"]
    C --> D["Download"]
    D --> E["Completed"]
```

The exact testing strategy is defined in `docs/TESTING.md`.

---

# 38. Architecture Constraints

The following constraints are mandatory:

1. The core downloader must remain local-first.
2. Electron must be used as the desktop framework.
3. React + TypeScript must be used for the renderer.
4. yt-dlp must remain isolated behind an application service.
5. FFmpeg must remain isolated behind an application service.
6. Renderer code must not execute system commands.
7. Renderer code must not access the filesystem directly.
8. Node.js integration must remain disabled in the renderer.
9. Context isolation must remain enabled.
10. IPC must use explicit, validated channels.
11. User input must never be converted into unsafe shell commands.
12. The architecture must remain extensible for future Chrome extension integration.
13. No remote backend is required for the core downloader.

---

# 39. Architecture Decisions

Important architectural decisions should be documented as ADRs.

Recorded ADRs:

```mermaid
flowchart TD
    ADR["docs/ADR/"] --> F1["001-build-time-yt-dlp-bundling.md"]
    ADR --> F2["002-build-time-ffmpeg-bundling.md"]
    ADR --> F3["003-electron.md"]
    ADR --> F4["004-local-first-architecture.md"]
    ADR --> F5["005-yt-dlp-integration.md"]
    ADR --> F6["006-ffmpeg-integration.md"]
    ADR --> F7["007-electron-security.md"]
    ADR --> F8["008-chrome-extension-integration.md"]
    ADR --> F9["009-playlist-downloads.md"]
```

Not all decisions need an ADR.

Create an ADR when a decision is significant, difficult to reverse, or likely to affect future architecture.

---

# 40. Source of Truth

Documentation responsibilities are separated as follows:

```mermaid
flowchart TD
    A["REQUIREMENTS.md"] -->|"What the product must do"| A1["requirements"]
    B["ARCHITECTURE.md"] -->|"How the product is structured"| B1["architecture"]
    C["ADR/"] -->|"Why significant decisions were made"| C1["decisions"]
    D["TESTING.md"] -->|"How the product is tested"| D1["testing"]
```

Before implementing a feature, the agent must consult the relevant documentation.

When an implementation changes an architectural decision, the agent must update the relevant documentation.
