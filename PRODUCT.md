# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

EasyDownload ships as a desktop Electron application (Windows, macOS, Linux). The platform value
records the renderer technology; the operating context is desktop, not a public website.

## Users

People who keep media files locally: archiving videos and playlists for offline viewing, extracting
audio from talks and music sets, and managing a download queue over long sessions at a desk. They
care about seeing format choices clearly, knowing what is currently transferring, and finding
completed files again later.

## Product Purpose

EasyDownload turns a media URL into a local file at a chosen quality. It inspects the source, lists
available formats, downloads through yt-dlp with pause/resume/cancel/retry, supports playlist
fan-out, converts completed files with FFmpeg, and keeps local download, conversion, and inspection
history. Success means the user can go from a link to the right file without guessing what will
happen or where it went.

## Positioning

The app is a local media console, not a browser wrapper: inspection, format selection, transfer
state, conversion, and file location are visible in one desktop workspace, and history stays on the
machine.

## Operating Context

- Desktop app used in focused sessions, often with a URL copied from a browser.
- Downloads can run for minutes, queue behind a concurrency limit, pause, fail transiently, or span a
  playlist with many entries.
- Completed files live in a user-chosen directory; converted files sit next to their source.
- The interface must remain usable while transfers stream progress updates.

## Capabilities and Constraints

- Electron main/preload/renderer split; the renderer uses a typed `window.mediaDownloader` bridge.
- URL inspection, video/audio format selection, playlist presets, download queue, pause/resume,
  cancel, retry, delete, history retention, notifications, conversions, and dependency status.
- No renderer filesystem access. File actions go through IPC.
- Existing workflows and accessible labels are load-bearing and must keep working.
- The redesign may replace the visual world but not the product facts, content, or behavior.

## Brand Commitments

The user chose a **broadcast console** world for the redesign: a deep blue-black control-room
surface, warm paper text, safety-orange signal accent, channel strips, and technical readouts.
The direction is committed; do not dilute it back into a generic dark dashboard.

## Evidence on Hand

- Working product code and tests under `src/`.
- Product requirements, architecture, and task history under `docs/`.
- No marketing photography, customer logos, testimonials, or benchmark claims exist; do not invent
  any.

## Product Principles

1. The task leads: transfers, formats, and file actions stay scannable at a glance.
2. State is physical and legible: a transfer should read like a live channel, not an anonymous card.
3. Technical detail is a feature, not noise: show formats, codecs, sizes, and destinations plainly.
4. Local ownership is visible: the user always knows what was captured and where it lives.
5. Familiar controls in a distinctive shell; never make the user re-learn pause, cancel, or open.

## Accessibility & Inclusion

Existing keyboard focus, native control semantics, status roles, and accessible names must survive
the redesign. Motion must respect `prefers-reduced-motion`.
