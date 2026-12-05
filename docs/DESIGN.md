# Visual Design — EasyDownload

Quiet Desk is the renderer's desktop visual system: a calm workbench for a local media downloader, with light and dark palettes. It is implemented in `src/renderer/styles.css` and the components under `src/renderer/components/`.

## Direction

- Desktop-first, not a responsive website. The window is a tool that stays open beside other work.
- Navigation on the left in LTR and on the right in RTL, the task in the middle, live transfer context on the right in LTR (left in RTL) when space allows.
- Restrained color, one layer of surfaces, hairline borders, and flat controls. Avoid decorative gradients, glass, glow, and oversized cards.
- Motion clarifies state changes; it never competes with the download workflow.

## Foundations

### Type

- UI and body: IBM Plex Sans (bundled WOFF2), with IBM Plex Sans Arabic for Arabic glyphs. Fallback: Segoe UI, system UI.
- Numerals in progress, sizes, speeds, and dates use tabular figures.
- Sizes: page title 24px/600, section title 17px/600, body 14px/400, controls 12.5–13.5px, meta 11.5–12px.
- Line height: 1.5 for body, 1.15–1.3 for headings.

### Spacing and shape

- Spacing follows a 4px base (4, 8, 12, 16, 20, 24, 28, 32).
- Radii: 6px controls, 8px rows and menus, 10px panels, 12px dialogs.
- Borders are 1px `--border`; controls use the stronger `--border-strong`.
- Shadows are reserved for popovers, menus, toasts, and dialogs (`--shadow-popover`). Content panels use a 1px border and at most `0 1px 2px` elevation.

### Color tokens

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#F6F8FB` | Window background |
| `--bg-subtle` | `#EEF2F7` | Hover surfaces, skeletons |
| `--surface` | `#FFFFFF` | Panels, rows, sidebar |
| `--surface-2` | `#F9FBFD` | Quiet nested surfaces |
| `--border` | `#DCE4EC` | Hairlines |
| `--border-strong` | `#C8D4E0` | Inputs and secondary buttons |
| `--text` | `#263746` | Primary text |
| `--text-muted` | `#67727F` | Secondary text (AA at 13px) |
| `--text-faint` | `#7B8794` | Non-text hints, dividers |
| `--primary` | `#567A9C` | Primary actions, active progress |
| `--primary-strong` | `#46688A` | Hover and active text |
| `--primary-soft` | `#E3ECF4` | Selection tint |
| `--accent` | `#8FAFC4` | Secondary emphasis |
| `--success` | `#4F7D5F` | Completed fills and markers |
| `--success-text` | `#3E6A4D` | Completed text at small sizes (AA on tints) |
| `--danger` | `#A85959` | Failed fills and destructive buttons |
| `--danger-text` | `#914B4B` | Error text at small sizes (AA on tints) |
| `--warning` | `#8A6A3E` | Paused |

`--text-faint` is reserved for icons, dividers, and decorative marks; readable labels use `--text-muted` or darker. Placeholders use `--text-muted`.

### Dark palette

The dark theme is selected through the Settings Appearance control (`System`, `Light`, `Dark`) and is persisted with the other preferences. `System` follows the operating system; `Light` and `Dark` override it. Electron's native theme source follows the same preference so native menus, dialogs, and window chrome match.

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#141A21` | Window background |
| `--surface` | `#1B222B` | Panels, rows, sidebar |
| `--surface-2` | `#202833` | Quiet nested surfaces |
| `--bg-subtle` | `#232C36` | Hover surfaces, skeletons |
| `--border` | `#2C3742` | Hairlines |
| `--border-strong` | `#3A4754` | Inputs and secondary buttons |
| `--text` | `#E6EBF0` | Primary text |
| `--text-muted` | `#A3AFBB` | Secondary text |
| `--primary` | `#8FB0CC` | Primary fills and active progress |
| `--primary-strong` | `#B3CEE3` | Hover and active text |
| `--primary-soft` | `#243749` | Selection tint |
| `--on-primary` | `#0F1A24` | Text on primary fills |
| `--success` | `#7FAF8D` / text `#A6CFAF` | Completed |
| `--danger` | `#D98B86` / text `#F0B3AF` | Failed and destructive |
| `--warning` | `#C4A06A` | Paused |
| `--progress-track` | `#2A3540` | Progress track |

State tints (`--success-soft: #1E3125`, `--danger-soft: #3B2524`, `--warning-soft: #362C1F`, `--info-soft: #21303D`) are dark, low-chroma surfaces. Focus rings and input glow use the lighter primary colour. The dark palette is applied through `data-theme="dark"` and, for the `System` preference, `prefers-color-scheme: dark`.

State tints (`--success-soft`, `--danger-soft`, `--warning-soft`) are used as quiet backgrounds, never as large fills.

### Interface language and layout direction

Settings offers an **Interface language** preference with `System`, `English`, and `العربية`. `System` uses Arabic when the first operating-system language is Arabic and English otherwise; manual choices are independent of the operating system. The choice is persisted with the other settings and applied without restarting the app.

The interface is translated through a typed catalog shared by the renderer and the main process (`src/shared/i18n/`). English is the source catalog and Arabic mirrors its keys, so every string exists in both languages. Renderer copy, empty/loading/error headings, dialogs, context menus, toasts, status labels, and validation messages switch immediately. The native application menu is rebuilt in the selected language; the About dialog and notification titles use it too. Download titles, file names, URLs, and backend error text are data: they are shown as received and never translated. Technical diagnostics from yt-dlp, FFmpeg, and settings remain in their source language under a localized error heading.

Layout direction follows the language when the **Layout direction** preference is `System`: Arabic is right-to-left and English is left-to-right. `Left to right` and `Right to left` remain manual overrides. The resolved language and direction are applied to `lang` and `dir` on the document root before the renderer mounts and update together when settings change.

The sidebar moves to the right in RTL, the Now panel to the left, and the format table, download rows, History, Settings, dialogs, context menus, toasts, scrollbars, and inline status marks follow the inline direction. Layout rules use logical properties (`border-inline-start`, `margin-inline-start`, `inset-inline-end`, `text-align: start`), so the same components render in both directions. Directional icons such as the sidebar collapse control and the Open queue chevron are mirrored, and progress fills grow from the inline start.

Mixed Arabic/Latin titles, playlist names, and file names are wrapped in `bdi dir="auto"`; URLs and hostnames are isolated as `dir="ltr"` so their separators keep the expected order. Truncated values keep a `title` tooltip with the full value. Alignment follows the UI direction rather than the language of the content. Dates and relative times follow the selected interface language: English keeps the existing formats, while Arabic formats History dates, day labels, and relative times in Arabic.

## Layout

- Application header: 52px, brand, current section, and a queue summary linking to the Queue page.
- Sidebar: 232px expanded, 60px icon rail. Collapsible with the footer control, `Ctrl+B`, or the View menu. Below 900px it always renders as a rail.
- Content: scrolls independently; page max-width 1000px (920px at ≥1240px), padded 28–32px.
- Now panel: 300px, visible at ≥1240px, lists up to four active/queued transfers and links to the queue. Hidden below 1240px.
- Page header: eyebrow, title, lede, optional actions. Primary actions sit at the inline end on wide windows and stack below the title under 760px.

## Components

- **Buttons:** primary (solid), secondary (outlined), quiet (text/icon), danger (solid red for destructive confirmation). 32px tall, 12.5px/500 label, visible focus ring.
- **Fields:** 36px tall, labelled, AA-muted hints. The command field on Home is the primary input.
- **Command card:** URL input, Inspect (primary), Clear (secondary) on one calm panel.
- **Media card:** thumbnail, kind label, title, meta, divider, section heading, and format table.
- **Format table:** format label with resolution/codecs/size detail, and a per-format Download action (disabled Downloading state when active).
- **Download row:** status left rule, thumbnail (completed only), title, source host, status badge, contextual actions, progress, file facts, metadata grid, conversions, and conversion controls. Rows are grouped by local day; playlists are nested groups with aggregate progress.
- **Status badge:** coloured dot, check (completed), or cross (failed), with a polite live region.
- **Progress bar:** 6px track; the fill moves with `transform: scaleX()`. Active = primary, paused = amber, completed = green, failed = red, cancelled = grey. Unknown progress is indeterminate only while inspecting/processing; queued stays still.
- **Confirmation dialog:** accessible modal for removing a history record, clearing history, and clearing the queue. Cancel is focused first; Escape cancels; focus returns to the trigger.
- **Context menu:** row actions on right-click, keyboard-focusable, closes on Escape, outside click, scroll, or resize.
- **Toast:** bottom inline end, role `status`, auto-dismisses; used for removals and cleared queues/history.
- **Empty state:** dashed panel with a quiet icon and one actionable sentence.
- **Settings:** panels for Appearance, Downloads, Behaviour, and Dependencies; a System/Light/Dark theme choice, a System/English/Arabic interface language choice, a System/Left-to-right/Right-to-left layout direction choice, directory picker, notifications, concurrency, dependency versions.

## Motion

| Event | Motion |
| --- | --- |
| Hover / focus / colour | 100–140ms, ease |
| Row entrance | opacity + 4px translate, 160–200ms, ease-out |
| Progress update | transform 240ms `cubic-bezier(0.22, 1, 0.36, 1)`; retargets from the current value |
| Dialog / menu | opacity (+ 2px/scale 0.98), 120–160ms, ease-out |
| Toast | opacity + 6px translate, 180ms |
| Completion icon | 200ms opacity/scale from 0.9 |
| Indeterminate | 2s linear drift, 26% segment, opacity 0.55 |

Rules:

- Do not animate layout properties (width/height/padding) for progress; use transforms.
- Do not continuously animate completed, failed, cancelled, or paused rows.
- Pause indeterminate and skeleton animation when the document is hidden.
- `prefers-reduced-motion: reduce` removes movement, keeps colour/opacity feedback, and shows a static indeterminate marker.
- Page changes are instant; navigation is keyboard-first.

## Accessibility

- WCAG 2.2 AA contrast for text; muted text tokens are darkened for 13px use.
- Visible `:focus-visible` ring on all interactive controls.
- Semantic landmarks: `header`, `nav[aria-label="Primary"]`, `main`, `aside[aria-label="Active downloads"]`.
- Progress bars expose `role="progressbar"`, min/max, and `aria-valuenow` when known; the visible label carries size, speed, ETA, and retry state.
- Modal dialogs use `role="dialog"`, `aria-modal`, labelled title and description, focus trap, Escape, and focus restoration.
- Context menus use `role="menu"` / `menuitem` and focus the first item.
- Downloads remain reachable and controllable by keyboard; destructive actions always confirm.
- `forced-colors` mode keeps borders and state markers visible.
- The document sets `lang` to the resolved interface language and `dir` to the resolved direction; dynamic titles, file names, and paths are isolated with `bdi` so mixed-direction runs keep their visual order.

## Keyboard and native integration

- Native application menu: File (New Download, Quit), Edit roles, View (Home, Downloads, Queue, Completed, Cancelled, Failed, History, Settings, Toggle Sidebar, zoom, fullscreen), Window, Help/About. The menu is rebuilt in the selected interface language when the preference changes.
- Shortcuts: `Ctrl+N` / `Ctrl+L` new download, `Ctrl+1…5` sections, `Ctrl+,` settings, `Ctrl+B` sidebar.
- Native directory picker for the download folder; confirmations are in-app desktop modals with native-equivalent semantics.
- Tooltips via `title` on icon-only controls; row actions are also available in the context menu.
- High-DPI: SVG icons and CSS borders; no raster UI assets.

## Desktop window behavior

- Default 1100×750; minimum 800×600 (unchanged from the shell).
- At 800px: sidebar becomes a rail, the Now panel is hidden, actions remain visible and reachable.
- At 1280px+: the Now panel appears and content keeps a readable measure.
- Resizing never hides information; columns wrap rather than clip.

## Out of scope

- Subtitles (future scope; no backend exists).
- Interface languages beyond English and Arabic.
