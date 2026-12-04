# Design

## World

**Broadcast console.** EasyDownload is a local media routing desk: sources come in, formats are
channels, transfers are live signals, and finished files land in an archive. The shell is a deep
blue-black control room with warm paper text, safety-orange signal accents, ruled panels, and
monospaced technical readouts. It is a committed replacement for the previous generic dark dashboard;
it is not a landing page and never puts expression ahead of the task.

## Palette

| Token        | Value     | Use                                             |
| ------------ | --------- | ----------------------------------------------- |
| `--ink-0`    | `#060e12` | rail, transport bar, input wells                |
| `--ink-1`    | `#091419` | main work surface                               |
| `--ink-2`    | `#0e1d23` | panels and channel strips                       |
| `--ink-3`    | `#14272f` | panel heads, hover surfaces                     |
| `--line`     | `#213b43` | hairline rules and panel borders                |
| `--paper`    | `#f1eadc` | primary text                                    |
| `--muted`    | `#8ba0a2` | secondary text                                  |
| `--signal`   | `#ff6b2c` | primary action, active state, progress, "on air"|
| `--ok`       | `#59d39f` | completed state                                 |
| `--warning`  | `#efc75e` | paused state                                    |
| `--danger`   | `#ff6565` | failure and destructive feedback                |

One accent: safety orange. Green, amber, and red are semantic state colors only. Warm paper text sits
on cool blue-black surfaces; there is one cool neutral family throughout.

## Type

- **Display / UI:** `Bahnschrift` (Windows DIN), falling back to `DIN Alternate`, `Segoe UI`,
  system sans. Used for page titles, panel headings, item titles, and buttons.
- **Body:** `Segoe UI` / system sans for prose, labels in sentences, and reading copy.
- **Data:** `Cascadia Mono` / `Consolas` / `SFMono-Regular` for eyebrows, codes, counters, status
  badges, format metadata, paths, and the transport bar.

Page titles are sentence case and large; technical labels are uppercase mono with wide tracking.
No serif faces. Body text stays at comfortable reading sizes; metadata may run dense.

## Shell and layout

```text
┌──────────────┬────────────────────────────────────────────────────┐
│ brand        │ ED  CONSOLE / SECTION              LOCAL WORKSPACE │  48px strip
├──────────────┼────────────────────────────────────────────────────┤
│ CONSOLE      │                                                    │
│  Home        │  eyebrow                                           │
│  Downloads   │  Page title                    actions             │
│  Queue       │  ─────────────────────────────────────────────     │
│  ...         │  content: panels, channel rows, racks              │
│ LIBRARY      │                                                    │
│  History     │                                                    │
│  Settings    │                                                    │
│ OUT / LOCAL  │  ● ON AIR  active transfer             3Q 2D 1F     │  50px transport
└──────────────┴────────────────────────────────────────────────────┘
```

- Sticky 264px left rail, collapsing to a 76px icon rail; labels and badges hide, icons remain.
- 48px console strip with breadcrumb path and local-workspace indicator.
- Work surface is a 1120px maximum column with 42px gutters.
- 50px transport bar is always visible; the document scrolls beneath the sticky console strip and transport bar, with bottom padding keeping the last actions clear.
- Panels use 6px corners; controls and rows use 3px; status labels use 2px. Pills are reserved for
  counters.

## Components

- **Capture panel:** a labelled input channel with a thin orange identity rule, URL well, primary
  Inspect action, and a plain-language hint. Disabled controls dim; focus uses an orange outline.
- **Signal monitor:** a static bar display that visualises the media/transfer metaphor without
  pretending to show real audio.
- **Source panel:** "SOURCE / LOCKED" head, wide thumbnail, title, and a channel list of formats.
  Each format row has a two-digit channel number, kind, resolution, codecs, size, and a bordered
  Download action that fills orange on hover.
- **Download row:** a rack strip with a status-colored top rail, thumbnail or status tile, title,
  status badge, segmented progress meter, metadata grid, and compact actions. Completed progress is
  green; failed is red; live is orange.
- **Playlist rack:** a bordered group with "RACK", title, `X of Y videos · N%`, Cancel playlist, and
  nested download rows.
- **History log:** day-grouped rows with a thumbnail, URL in mono, inspected time, and Inspect/Delete
  actions.
- **Settings:** numbered panels (Storage, Behavior, Dependencies) with ruled heads and mono status
  readouts.
- **Empty states:** dashed console plates with a small signal mark and a sentence that tells the user
  what will fill the space.
- **Transport bar:** LED, ON AIR/STANDBY, active title, percent, animated meter (live only), and
  queue/done/failed counters. Animation stops under reduced motion.

## Motion

State feedback only, 150–250ms: hover/press on controls, progress width, panel entrance none. The
live LED pulses and meters animate while a transfer is active; both become static under
`prefers-reduced-motion`. No page-load choreography.

## Responsive

- ≤980px: permanent 76px icon rail, tighter page gutters.
- ≤760px: hero stacks, capture controls stack, source media stacks, download rows keep a compact
  96×54 thumbnail beside the text, converted-file actions stack, settings panels become one column,
  transport counters/meter hide, console strip drops its workspace label.
- The app keeps all controls within the viewport; the document scrolls beneath the sticky console
  strip and transport bar.

## Do not

- No glassmorphism, neon glow, gradient text, or generic purple/indigo accents.
- No serif display faces or mixed accent hues.
- No rounded pill buttons for primary actions; pills are counters and status chips only.
- No motion on frequent navigation, scrolling, or reading content.
- Do not hide product facts (format codecs, file sizes, paths) behind decorative summaries.
