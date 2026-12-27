# AGENTS.md — desktop-media (Electron App)

## Overview

Electron desktop app for local media library management with AI-powered analysis.
Uses Vite for bundling, React 19 for the renderer, SQLite for persistence, and local AI models (Ollama) plus optional cloud AI.

---

## Architecture

```
electron/               # Main process (Node.js)
  main.ts               # App lifecycle entry (thin — delegates to modules)
  ipc/                  # IPC handler modules grouped by feature
  db/                   # SQLite database modules
  *.ts                  # AI pipelines, face detection, sidecar management
src/
  renderer/             # React renderer process
    App.tsx             # Root component (thin orchestrator)
    components/         # Desktop-specific UI (see Renderer components below)
    hooks/              # Desktop-specific React hooks
    stores/             # Zustand store composition (shared slices + DesktopSlice)
    lib/                # Utilities, formatters, constants
    types/              # Desktop-specific types
    actions/            # Automatable action registries
  shared/
    ipc.ts              # IPC channel definitions and types (shared between main and renderer)
```

### Renderer components

- Prefer **thin route/workspace files** (under ~200 lines) that compose hooks and children.
- When a screen grows past the [file size limits](../../CLAUDE.md#2-file-size-and-decomposition), extract **sub-components** into `src/renderer/components/<feature>/` (examples: `smart-albums/`, `progress-dock/`, `folder-ai-summary/`). Keep the public import path stable when it is wired from many parents (for example `SmartAlbumsWorkspace.tsx` importing from `./smart-albums/…`).
- The folder dashboard has two presentations, `folder-ai-summary/` ("Compact cards") and `folder-ai-summary-classic/` ("Classic"), of one model from `use-folder-ai-summary-view-model.ts`. A change to data or actions goes into the shared hooks and must work in both.
- **Pure helpers** for UI-specific trees, labels, or toggles live in `src/renderer/lib/` with co-located `*.test.ts` files — not inside hooks unless they need React.

---

## Key Conventions

### IPC Handlers

- All IPC channels are defined in `src/shared/ipc.ts` (`IPC_CHANNELS` constant).
- Handler registration is grouped by feature domain in `electron/ipc/`:
  - `folder-handlers.ts`, `analysis-handlers.ts`, `face-handlers.ts`, `metadata-handlers.ts`, `semantic-handlers.ts`, `settings-handlers.ts`
- Central registration in `electron/ipc/register-all.ts`.
- Each handler file exports a `register*Handlers(deps)` function that receives dependencies (BrowserWindow, database, etc.).

**People directory — similar face counts:** Cached counts ship with `listPersonTagsWithFaceCounts` (`person_centroids.similar_untagged_face_count`). On-demand live recompute uses `startSimilarUntaggedFaceCountsJob` / `cancelSimilarUntaggedFaceCountsJob` and `similarUntaggedCountsProgress` events (`electron/ipc/face-tags-handlers.ts`). Renderer: `DesktopPeopleTagsListTab`, `bindSimilarUntaggedCountsProgress`, `DesktopProgressDock`. Product UX: `docs/PRODUCT-FEATURES/04-people-and-faces/04-person-directory.md`, `docs/PRODUCT-FEATURES/09-background-processing/02-progress-dock.md`.

### Store Composition

- Desktop store composes all 11 shared slices from `@emk/media-store` plus `DesktopSlice`.
- Store is created in `src/renderer/stores/desktop-store.tsx` via `createDesktopStore()`.
- `DesktopSlice` manages: library roots, folder tree, folder analysis status, face/photo analysis settings.
- Use `useDesktopStore(selector)` for reactive reads, `useDesktopStoreApi()` for imperative access.

### Automatable Actions

- All user-facing operations (open folder, start analysis, toggle fullscreen, search, etc.) must be exposed as named functions in action registries under `src/renderer/actions/`.
- Action functions receive explicit parameters and call store actions or IPC — they never read React component state directly.
- UI components and automation scripts call the same action functions.

### Popup Menus

- A new menu takes its keyboard use from `src/renderer/hooks/use-menu-keys.ts` (`useMenuKeys`): focus on open, arrows, Home, End, Escape, Tab and a press outside. Build it from `components/popover-menu.tsx`.

### Navigation

- `src/renderer/hooks/use-desktop-navigation.ts` owns which view is open: one state object (`DesktopNavigationState`). It returns the state, the actions and a few setters. Actions and setters keep their identity between renders, because effects depend on them.
- Pure transitions in `src/renderer/lib/navigation-state.ts` (sections and pages) and `navigation-main-pane.ts` (dashboard, rotation review, duplicates, similar images) are the only place that changes the state. They return the same object when nothing changes.
- `src/renderer/actions/navigation-actions.ts` has one action per destination, `folder-navigation-actions.ts` opens folders, and `main-pane-actions.ts` holds the special views.
- `src/renderer/lib/navigation-path.ts` maps each destination to its path and back.
- Add a new page in these files (type, path, transition, action), not in `App.tsx`.
- The frame is in `src/renderer/components/app-frame/` and uses `@emk/app-nav`. The layout of the panel is `navigationPanel` in the settings.
- A new page also gets an entry in `src/renderer/lib/app-panel-profile.ts`.
- Content of the panel (folder tree, albums): choosing an item calls `useAppPanelItemSelect()`, which hides a floating panel. Folding does not call it. A Tailwind `group` needs a name, because the panel is an unnamed one. No dialog is rendered inside the panel, or the dock and sticky titles cover it. A dialog that opens from the panel goes into `panelDialogs` of `DesktopAppFrame` (in `App.tsx`), and `PanelSheetGuard.tsx` has to read the state that asks for it: in a narrow window the panel is a modal sheet, which has to close first.

### Top Bar

- Every page has one title, in the bar that `@emk/app-nav` draws above it. It comes from `src/renderer/lib/page-title.ts`, which checks the views in the order of `DesktopAppMain`: change both together. A page renders no `h1`. A new page adds its row there.
- The actions of a page go into the bar with `PageActions` (`components/ui/page-actions.tsx`), rendered in the page itself. No effect sends a title or actions to the frame, and no page stays mounted while it is hidden, because its actions would stay in the bar.
- A view on top of another page closes with `CloseViewButton` as its last action. A detail inside a page has an arrow and `PageHeader` (`h2`) in the page.
- A popover in the bar uses `hooks/use-dismiss-popover.ts`: Escape and a press outside close it, and Escape gives the focus back to its button.
- The actions must fit at 683px (1024px at 150% zoom). Only the title is cut off, and its tooltip shows it in full.

### Libraries

- UI in `src/renderer/components/library-profiles/` (texts in `library-text.ts`) and `src/renderer/startup/LibraryOpenFailure.tsx`. State is `libraryProfiles` in `src/renderer/stores/library-profiles-slice.ts`. Actions are in `src/renderer/actions/library-ui-actions.ts`, `library-folder-actions.ts` (adding a folder) and `library-profile-actions.ts` (IPC calls). The main process side is `electron/library-profiles/`.
- `LibrarySwitcher` is in the footer of the navigation panel, beside Settings.

### Writes into the User's Files

- Code that writes into, moves or deletes the user's media files takes `beginUserFileWrite()` from `electron/lib/user-file-writes.ts` before its first database change, and calls the result on every path when the write and its database update are done. For `null` the app is about to restart: change nothing.

### Restarting the App

- Restart the app only through `restartApp()` from `electron/library-profiles/restart-app.ts`. Call it only after `closeUserFileWrites()` gave `true`, because it cuts running writes into photo files. `reopen` is the exception, because no library is open. It uses `app.exit`, which skips `before-quit`. New cleanup for quitting goes into both: `before-quit` in `electron/main.ts` and `restartApp()`.

### SQLite Database

- Modules in `electron/db/` — one file per domain (media-analysis, face-embeddings, face-tags, semantic-search, etc.).
- Use `getDesktopDatabase()` from `electron/db/client.ts` to get the database instance.
- Vector search via `SQLiteVectorStoreAdapter` in `electron/db/vector-store.ts` (implements `VectorStoreAdapter` from `@emk/shared-contracts`).
- Files that belong to one library (database, face crops, folder list) go under `getActiveLibraryDataDir()` from `electron/library-profiles/active-library.ts`, never directly under `userData`.
- Save the folders of a library only through `writeSettings` in `electron/storage.ts`. It leaves out new folders that belong to another library and returns the settings as saved, so use the returned value.
- Read and replace `media-settings.json` only through `electron/library-profiles/shared-settings.ts`. `readSettings` rejects when the file cannot be read and was not read before. Never turn that into defaults that can be saved.
- A new table with rows of a media item goes into `electron/db/media-item-cascade.ts`, one with rows of a folder path into `electron/db/forget-folder-records.ts`. Delete media items only through these files. Run long deletions in small transactions with a pause after each, because the database blocks the main process.

### Provider Adapters

Desktop implements the shared adapter interfaces from `@emk/shared-contracts`:

| Interface | Desktop Adapter | Location |
|-----------|----------------|----------|
| `VectorStoreAdapter` | `SQLiteVectorStoreAdapter` | `electron/db/vector-store.ts` |
| `EmbeddingProviderAdapter` | `OllamaEmbeddingAdapter` | `electron/adapters/ollama-embedding-adapter.ts` |
| `AiProviderAdapter` | Ollama (inline, wrap when needed) | `electron/photo-analysis.ts` |
| `FaceDetectionProviderAdapter` | RetinaFace sidecar (wrap when needed) | `electron/face-detection.ts` |
| `MediaRepository` | SQLite modules (wrap when needed) | `electron/db/*.ts` |

To swap a provider (e.g., replace Ollama with a different embedding model), create a new adapter class implementing the shared interface and register it in place of the current one.

### AI Pipelines

- Photo analysis: `electron/photo-analysis.ts` (model interaction) + `electron/photo-analysis-pipeline.ts` (orchestration with rotation).
- Face detection: `electron/face-detection.ts` (API calls to RetinaFace sidecar).
- Face embedding: `electron/face-embedding.ts` (CLIP embeddings via Ollama).
- Semantic search: `electron/semantic-embeddings.ts` (multimodal embedding).
- All AI operations go through provider interfaces from `@emk/shared-contracts`.

### ExifReader + XMP in Node

- Pass **`domParser: createExifReaderDomParser()`** from `@emk/media-metadata-core` into **`ExifReader.load`** so XMP blocks parse under Vite-bundled Electron main (native `DOMParser` is absent there). Dependency: **`@xmldom/xmldom`** (via `@emk/media-metadata-core`).

### Metadata scan completion vs AI follow-up

- `upsertMediaItemFromFilePath` (`electron/db/media-item-metadata.ts`) returns `needsAiPipelineFollowUp`: true for **new** catalog rows or when **`invalidateMediaItemAiAfterMetadataRefresh`** runs (content/geometry/hash-driven invalidation per `shouldInvalidateAiAfterCatalogUpdate`); false for metadata-only updates that skip invalidation.
- `runMetadataScanJob` (`electron/ipc/metadata-scan-handlers.ts`) aggregates **`filesNeedingAiPipelineFollowUp`** and per-folder **`needsAiFollowUp`** into `MetadataScanProgressEvent` `job-completed` (`src/shared/ipc.ts`).
- Renderer (`bindMetadataScanProgress`): **`foldersWithCatalogChanges`** (sidebar amber outline) reflects folders with catalog **created** or **updated**, including non-invalidating updates. `job-completed` still carries **`filesNeedingAiPipelineFollowUp`** for logs and future UI. Product UX: `docs/PRODUCT-FEATURES/02-catalog-and-metadata/07-ai-result-invalidation.md`, `docs/PRODUCT-FEATURES/08-insights-and-library-health/04-failed-files-and-folder-status.md`.

### AI image search (hybrid)

Desktop **AI image search** ranks primarily from **vision** and **description-vector** similarity, merged with **Reciprocal Rank Fusion (RRF)**:

1. **Vision** — query text embedded with `search_query:` vs stored **image** embeddings (same job as “Index images for AI search”).
2. **Description vectors** — query vs **text** embeddings built with `search_document:` from AI title+description (written after analysis; folder-scoped **AI description embedding** menu backfills older libraries — temporary UI).
3. **SQLite FTS5** over AI title/description runs **in parallel** for diagnostics; it is **not** merged into RRF.

Optional **keyword re-rank** after RRF (Advanced search + **Settings → Keyword match reranking** + per-modality keyword thresholds) re-orders by keyword hit count, then raw RRF score.

Product UX and behavior: `docs/PRODUCT-FEATURES/05-search-and-discovery/README.md`.

### Sidecar Processes

- RetinaFace Python service runs as a child process.
- Managed in the main process with health checks and graceful shutdown.
- Port management and conflict resolution handled at startup.

---

## Styling (renderer)

- **Tailwind CSS 4** is the primary styling method for `src/renderer/`. Prefer utility classes on `className` over new rules in [`styles.css`](src/renderer/styles.css).
- The names of colors and radii (e.g. `bg-card`, `text-foreground`, `border-border`, `bg-secondary`, `text-muted-foreground`, `rounded-lg`) come from `@emk/ui-kit/theme.css`, and the values from `:root` in [`styles.css`](src/renderer/styles.css). The `@theme inline` block there has only the names of this app, such as `bg-tint`. `lib/theme-contrast.test.ts` checks the contrast of the values.
- **No fixed colors.** `lib/design-tokens-guard.test.ts` fails on hex, `rgb()`, `hsl()` and `oklch()` with numbers, named colors in inline styles, palette classes (`bg-slate-700`, `text-white`), `text-[13px]`, `outline-hidden`, and `bg-primary` outside `buttonClass`, here and in `packages/media-viewer`. Its short list of exceptions names a reason for each. Add to it only what no token can express. The folder `folder-ai-summary-classic/` is exempt, because it keeps the old look.

| Token | Used for |
|---|---|
| `background`, `card`, `popover` | page; cards, tables, menus and dialogs |
| `sidebar`, `scrim`, `overlay` | sidebar and dock; controls over a photo; behind dialogs |
| `accent`, `muted`, `secondary` | hover and quiet fills. `accent` is not the blue |
| `foreground`, `muted-foreground` | text; secondary text, without opacity |
| `border`, `input` | lines and card edges; edge of text fields and selects |
| `highlight`, `tint` | selection, focus, progress; background of what is selected |
| `primary` | see the rule for the blue |
| `success`, `warning`, `destructive` | done; needs attention; failed |

- **One rule for the blue:** `text-primary`, `border-primary` and `ring-primary` are the light blue. Other solid fills are `bg-highlight` with `text-background`. Selected surfaces are `bg-tint` without a hover color. `bg-primary` is the darker fill of the main button, only through `buttonClass({ variant: "primary" })`.
- **Three text sizes:** `text-base font-semibold` for headings in pages and dialogs, `text-sm` for everything else (default of the page), `text-xs` for status words, captions and badges.
- **Focus:** the base rule draws the outline. Do not remove it with `outline-hidden`, `focus:outline-none` or `focus:ring-0`; the guard test fails on them. Inside a box that cuts its content, add `focus-visible:-outline-offset-2`.
- **Shared primitives** in `components/ui/`, use them before writing classes:
  - `buttonClass()` for every button: `primary` (one per screen), `secondary`, `ghost` for icon buttons, `danger`, and `selected` for toggles.
  - `TabList`, `PageHeader` (an `h2` for a detail in a page or a dialog, `titleAccessory` for the help button), `HelpButton` (small beside a heading, `size="icon"` in the top bar), `RefreshButton`, `Notice` (amber or red message), `ProgressBar`, `StatusDot`, and the classes of `data-table.ts`.
  - Every dialog has `role="dialog"`, `aria-modal`, a name, and `useDialogFocus(open)` from `hooks/use-dialog-focus.ts` on its container (`tabIndex={-1}`). Questions use `ConfirmActionDialog`.
- **Status** comes from `lib/work-status.ts`: not started gray, in progress blue, needs attention amber, done green. Red means that every file failed. A finished run with some failed files is done, with `failedCountLabel()` in red beside it. Never show a status by color alone.
  - `StatusDot` is the mark in the dashboard and in the status line above the grid. `FolderStatusMark` is the mark in the folder tree, with its own shape for each state. Amber is only for the dashboard, never for the tree or the status line.
  - The rules for the folder status are in `src/shared/folder-status.ts`. Only the jobs in `folderScanning.folderStatusJobs` count, and a job without files is skipped. The main process returns counts per job (`electron/db/folder-status-progress.ts`), the renderer makes the status and the tooltip.
  - The tree and the dashboard share the SQL conditions in `electron/db/folder-ai-job-sql.ts`. Rotation is stored in the large `ai_metadata` text, so read it only when it is selected and only once per file.
- **Do not add new BEM-style class blocks** to `styles.css` for new UI. Reserve it for `@import`, `@source`, `@theme`, `:root` values, `@layer base` resets, and rare cases Tailwind cannot express (e.g. some `::webkit-details-marker` rules).
- The base rule for `button` leaves out the controls of the shared panel (`@emk/app-nav`), which bring their own look. The app's own buttons inside the panel keep it. `lib/shared-styles.test.ts` checks this and the order of the imports.
- `rounded` is 4px, `rounded-sm/md/lg` follow `--radius`. Do not run the Tailwind upgrade tool.
- Inside `space-y-*`, children must not set their own `m-0`.
- Use **`cn()`** from [`src/renderer/lib/cn.ts`](src/renderer/lib/cn.ts) (`clsx` + `tailwind-merge`) for conditional / merged classes. Shared `@emk/media-viewer` components use the same theme classes, except the photo viewer, see [its AGENTS.md](../../packages/media-viewer/AGENTS.md).
- **`dark` class:** The root layout should keep `class="dark"` on `<html>` (see `main.tsx`) so the `dark:` variant (from `@emk/ui-kit/theme.css`) applies.

---

## Commands

```bash
pnpm dev                  # Start Electron + Vite dev (from monorepo root: pnpm dev:desktop)
pnpm build                # Build main + renderer (Vite) into dist-electron / dist-renderer
pnpm run dist:win         # From apps/desktop-media: NSIS installer under release/artifacts (unsigned; Windows host)
pnpm run dist:linux       # AppImage + deb under release/artifacts (run on Linux or WSL2; needs build-essential + python3)
pnpm run dist:linux:dir   # Unpacked linux dir only (faster smoke); output under release/artifacts/linux-unpacked
pnpm test                 # Run tests (Vitest)
pnpm run test:visual:capture  # Screenshots of the built app into EMK_VISUAL_OUT_DIR (build first)
pnpm run test:visual:compare  # Compares EMK_VISUAL_BEFORE_DIR with EMK_VISUAL_AFTER_DIR into EMK_VISUAL_DIFF_DIR
```

Visual suite (`tests/visual/`):

- `capture-screens.spec.ts` captures the main screens with the E2E photos. `capture-states.spec.ts` captures folder states (done, in progress, failed, not started) and the 1024x720 window. `capture-dialogs.spec.ts` captures help slides, open settings, dialogs and ended jobs in the dock. `capture-viewer.spec.ts` captures the photo viewer (white and black photo, video, slideshow) and every tab of the info panel, with the library and handlers of `mock-viewer-content.ts`. All use `capture-helpers.ts`.
- `visual-library.ts` deletes and creates the library `<temp folder>/emk-visual/Family archive` in every run, so paths on the screens stay the same. `mock-folder-states.ts` replaces the folder coverage and summary handlers with fixed numbers from `folder-state-reports.ts` and `folder-state-details.ts`.
- `captureScreen` takes `{ tall: true }` or `{ size: SMALL_VIEWPORT }` (1024x720).

Linux packaging requires compiling native addons (`better-sqlite3`, etc.) for Electron on that OS. Do not run `dist:linux` from Windows against the same tree unless using a Linux environment (WSL2, container, CI). Step-by-step WSL2 setup, packages, and manual AppImage/deb tests: [docs/desktop-wsl-linux-build.md](../../docs/desktop-wsl-linux-build.md).

This app is intended to be distributed under an open-source license (see `LICENSE` in this directory). The surrounding monorepo may include other proprietary or open-core apps; only files under `apps/desktop-media/` are covered by that license unless noted otherwise.

---

## File Size Limits

| Category | Max lines |
|---|---|
| IPC handler group | 200 |
| React component | 300 |
| Custom hook | 200 |
| Electron main entry | 100 |
| Utility module | 150 |

If a file exceeds these limits, decompose it into focused sub-modules.

---

## Dependencies

- `@emk/media-store` — Shared Zustand slices
- `@emk/media-viewer` — Shared UI components
- `@emk/shared-contracts` — Domain types and adapter interfaces
- `@emk/sdk-media-api` — Sync API client
- `better-sqlite3` — SQLite driver
- `jimp` — Image manipulation
- `exifreader` — EXIF metadata parsing
- `zustand` + `immer` — State management
