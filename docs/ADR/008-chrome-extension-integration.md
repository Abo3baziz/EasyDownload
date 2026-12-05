# ADR-008: Chrome Extension Integration

## Status

Accepted

## Context

A future Chrome extension will detect downloadable media on web pages and hand supported URLs to the desktop application (EXT-001, EXT-002). The extension is explicitly out of scope for the MVP (section 4.1 and section 10 of `docs/REQUIREMENTS.md`), but the architecture and its security boundary must be fixed now so the integration can be implemented without rework.

The extension acts as a **discovery and control layer**, not the download engine: it detects media, presents it to the user, and forwards the selection to the desktop application, which remains responsible for inspection, downloading, and file management (EXT-002). The Electron main process stays the only component that runs yt-dlp/FFmpeg and touches local files (ADR-004, ADR-007).

Several communication mechanisms were considered:

- **Chrome Native Messaging**: Chrome launches a registered native host executable and exchanges length-prefixed JSON messages over stdio. It is documented, local-only, and needs no network listener, but the host is tied to the extension's channel lifecycle and therefore cannot be the long-running desktop application itself.
- **Direct local IPC from the extension**: browser extensions cannot open named pipes or Unix domain sockets, so this is not available without an intermediary.
- **Controlled localhost communication**: the desktop app listens on a local port and the extension sends authenticated HTTP requests. This is straightforward across platforms, but it adds a network listener, port management, origin handling, and authentication that must hold against arbitrary local processes.
- **Custom protocol handler**: launching the app from a URL is easy to trigger from unrelated pages and awkward for a request/response exchange.

## Decision

Use Chrome Native Messaging as the extension-to-desktop transport, with a thin native host that relays requests to the running Electron main process over user-scoped local IPC.

- The extension sends a detected media URL and minimal metadata (page URL, title, media type) after the user confirms. It never sends files, filesystem paths, shell commands, or credentials.
- A small native messaging host executable is shipped with the desktop app and registered by its installer through a native messaging manifest. The host is not the Electron application: the app is long-running and owns download state, while a native host process is short-lived and exists only for the Chrome channel.
- The host connects to the running Electron main process over a local endpoint that is scoped to the current user: a named pipe on Windows and a Unix domain socket on macOS/Linux. There is no TCP listener and no public API. The endpoint relies on the platform user boundary (pipe ACL on Windows, socket file permissions on macOS/Linux): other OS users cannot reach it, and any process already running as the same user shares that boundary.
- The native messaging manifest lists only the extension ID in `allowed_origins`. The host also validates the origin argument Chrome passes at startup and rejects any other caller. The endpoint is never exposed to renderer code, and the main process validates every message before acting on it.
- Messages are versioned, typed JSON with a fixed maximum size. The main process validates the protocol version and every payload at the boundary using the existing zod schemas, including the media URL (http/https only), and normalizes the data before use. Unknown message types, unsupported versions, malformed payloads, and oversized messages return structured errors.
- The protocol is request/response and intentionally small: `ping` reports whether the app is running and the protocol version, and `handoff` passes one URL with metadata for inspection or download. The app rate-limits requests on the relay channel and rejects bursts.
- If the app is not running, the host returns a structured `app_not_running` error. If the host or manifest is missing, Chrome reports that the native host is unavailable. In both cases the extension prompts the user to start EasyDownload and continue there. The host does not launch the app automatically: auto-launch would let any allowed caller start a background process and would hide the failure from the user.
- The host exits when Chrome closes the channel. The app treats each connection as ephemeral and keeps no state tied to the browser session.
- The extension requests minimal permissions: `nativeMessaging` plus the host permissions, `activeTab`, or `scripting` access needed for a user-initiated detection flow. It must not scan every resource on every page or run continuous background inspection.
- Handoff requests reuse the existing main-process services and checks. URLs go through the same validation as the app's own IPC, duplicate downloads are rejected by the existing rules, and the extension cannot choose the download directory or bypass the path guard.

Implementation is future work and is not part of the MVP. The extension and native host do not exist yet; this ADR only fixes the transport, boundaries, and security model they must follow.

## Consequences

Easier:

- The integration needs no network listener, public port, or remote service, so it stays consistent with the local-first model (ADR-004).
- Chrome owns host lifecycle and message framing, so the extension uses a documented browser API (`nativeMessaging`) instead of custom socket or HTTP code.
- The app remains the single owner of inspection and downloads, and validation and rate limiting live at the same boundary as the existing IPC.
- The thin host keeps the long-running app independent of the browser: closing Chrome or the native channel cannot interrupt an active download.

Harder:

- Installation and updates must register a native messaging manifest in the browser-specific location for each platform, and keep the host path valid after the app moves or updates.
- The host is a second executable and a second IPC hop (extension to host, host to app). Its protocol and error handling must stay compatible with the app version.
- Users must have the app running; a closed app produces a prompt instead of a seamless handoff.
- Native messaging manifest locations and installation rules differ between Chrome, Edge, and other Chromium browsers, so each supported browser needs explicit handling.
- Browser extension stores may review the extension independently of the desktop application, and the native host registration becomes part of the installation footprint.
