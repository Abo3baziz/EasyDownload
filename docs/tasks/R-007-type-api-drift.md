# R-007: Type and API drift cleanup

- **Status:** In Review
- **Priority:** Low
- **Category:** Refactoring / Type safety
- **Branch:** `feature/history-retention-cleanup`

## Source

- `src/main/services/download/download-manager.ts:52,68-71,209` — `getRetryDelayMs` is typed `() => number`
  but called with an `attempt` number; the docs and tests promise per-attempt delays
- `src/main/services/filesystem/file-manager.ts:10,26-29` — `FileManager.isPathInside` duplicates the
  standalone `isPathWithin` and is unused in production
- `src/shared/types/preload.ts:31` — `getDependencies()` is exposed by preload but never called by the
  renderer; `DependencyManager.checkAll()` has no UI consumer (FR-019 version display)
- `src/main/services/settings/settings-manager.ts:21-25` — the codec/concurrency limits duplicate the
  IPC schema (`src/shared/schemas/index.ts:37-43`), so they can drift

## Problem

Small contract drifts make the code harder to trust:

- A caller cannot pass `(attempt) => delay` without a cast, despite the documented injectable retry
  policy; the fallback is the only place attempts are used.
- Two near-identical path-containment helpers exist; future fixes can land in the unused one.
- Dead preload surface implies functionality that does not exist, and FR-019's dependency version
  detection is never surfaced to users.
- Duplicated validation limits can disagree after a change.

## Fix

- Type the retry-delay option as `(attempt: number) => number` and cover per-attempt delays in a test.
- Remove `FileManager.isPathInside` or make `path-guard` use it as the single implementation.
- Either add a small dependency-status UI (versions/availability, FR-019) or remove the unused preload
  method and document why.
- Define concurrency bounds in one shared constant used by both schema and manager.

## Resolution

- `getRetryDelayMs` is typed `(attempt: number) => number`; tests verify attempts 1–4 and the custom
  delay hook receives the attempt.
- Removed the unused `FileManager.isPathInside`; `isPathWithin` remains the single production
  containment helper used by the IPC path guard.
- `getDependencies()` is now wired to a Settings **Dependencies** section that shows yt-dlp/FFmpeg
  availability and versions (FR-019), with renderer tests.
- Concurrency bounds come from `DEFAULT_SETTINGS.minConcurrencyLimit`/`maxConcurrencyLimit`, shared by
  the settings manager, IPC schema, and Settings page.
- Also aligned Home audio-format ordering with the merge/playlist quality fallbacks (tbr, size,
  numeric id) as a follow-up to E-013.

## Acceptance Criteria

- [ ] `getRetryDelayMs` accepts an attempt argument and is tested.
- [ ] One path-containment implementation remains, used by production code.
- [ ] No unused preload API remains (or it is wired to a UI consumer).
- [ ] Concurrency limits come from one source of truth.
- [ ] `npm run typecheck` and tests pass.
