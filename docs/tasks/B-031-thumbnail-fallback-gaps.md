# B-031: Thumbnail fallback gaps on Home and stale error state

- **Status:** In Review
- **Priority:** Low
- **Category:** Bug / UI resilience
- **Branch:** `bugfix/renderer-history-polish`

## Source

- `src/renderer/components/MediaThumbnail.tsx:10-24` — `failed` is never reset when `src` changes
- `src/renderer/pages/HomePage.tsx:225-230` — media thumbnail is a raw `<img>`
- `src/renderer/pages/HomePage.tsx:310-315` — playlist thumbnail is a raw `<img>`

## Problem

1. Home media and playlist cards use a plain `<img>`; when the remote thumbnail is unavailable or
   blocked by CSP, the user gets a broken image instead of the "No thumbnail" fallback used on
   Downloads and History. FR-003 requires graceful handling of unavailable metadata.
2. `MediaThumbnail` keeps `failed = true` for the lifetime of the component instance. If the same
   entry is refreshed with a new (valid) thumbnail URL — e.g. re-inspecting a URL in History — the
   fallback remains even though the new image would load. React reuses the component because the
   history entry keeps the same id.

## Fix

- Use `MediaThumbnail` (or equivalent error handling) on the Home media and playlist cards.
- Reset `failed` when `src` changes (`useEffect` on src, or derive a keyed state value).
- Add tests for image error → fallback and src change → retry.

## Resolution

- Home media and playlist cards now use `MediaThumbnail`, so unavailable thumbnails show the same
  `No thumbnail` fallback as Downloads/History.
- `MediaThumbnail` tracks the failed source and resets when `src` changes; History also passes a
  `retryToken` based on the entry timestamp, so a re-inspection with the same thumbnail URL retries.
- Added fallback, source-change, and same-source retry tests plus the media-card fallback style.

## Acceptance Criteria

- [ ] Home cards show the same `No thumbnail` fallback as Downloads/History.
- [ ] A refreshed history entry with a new thumbnail displays it.
- [ ] Existing thumbnail tests still pass.
