# PF: Folder status checklist

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

The mark beside a folder in the tree says how far the AI work is. Today it always counts three jobs, and the setting "Image analysis pending — folder icon" only changes a color. This phase lets the user choose which jobs count.

**Approved by the user (2026-12-25)**
- Setting "Counts toward folder status", one checkbox per AI job: face detection, AI search index, image analysis, rotation, speech to text, geo-location. It replaces "Image analysis pending — folder icon".
- Default: face detection, AI search index and image analysis. Stored settings with `green` start with image analysis off, `red` and `amber` with it on.
- The color means the completion of the selected jobs, not the folder scan. A job that does not apply to a folder is skipped.
- Gray not started, blue in progress, green all selected jobs done, red only when all failed. Finished with some failed files stays green.
- The tooltip lists what is open, for example "Image analysis: 40 of 148".

**Rules**
- [CLAUDE.md](../../../../CLAUDE.md) (sections 1 to 4, 7, State Management, Testing), [apps/desktop-media/AGENTS.md](../../../../apps/desktop-media/AGENTS.md) (Styling, Status, visual suite).
- The user's rule above PD.4a in [PD-visual-design.md](./PD-visual-design.md): a clean UI with few labels. A clear mark stands alone, and is as large as the icons beside it.
- No em dash in new texts of the app.
- The repo is public: no private paths, names or addresses in code, tests, docs or captures.

**What earlier phases left**
- PD: `lib/work-status.ts` with colors and words, `StatusDot`, the status strip as one line, failed files counted in the tree. Open point: the marks in the tree differ only by color.
- PR 85 (more than one library): only `libraryRoots` belong to one library. All other settings are in the shared `media-settings.json`.

**What P4 builds on**: `SidebarTree` moves into the shared panel. The mark, its tooltip and its description for screen readers must need nothing from the old sidebar.

**Where to work**: `C:/EMK-Dev/worktrees/ai-media-library-shared-app-nav`, branch `feat/shared-app-nav-folder-status`. Paths below are relative to `apps/desktop-media/`, unless they start with `docs/` or `.cursor/`. `R/` is `src/renderer/`, `RC/` is `src/renderer/components/`. Find code by name, not by line.

**Check** (every step): `pnpm typecheck && pnpm test`, then in `apps/desktop-media`: `pnpm build` and `pnpm test:e2e:ci-smoke`. Two unit tests of `native-face-real-image` fail on this machine without this work. "Specs pass" means: no failure that is not in the list of older failures in the PD file.

## Design

### 1. Decisions

| # | Question | Decision | Why |
|---|---|---|---|
| F1 | Who computes the status? | The main process returns **counts per job**. The renderer computes the status with one pure function in `src/shared/folder-status.ts` | The tooltip needs the counts anyway. Turning a job off changes the tree at once, without a query |
| F2 | How do the tree, the subfolder table and the strip agree? | All three use `jobWorkStatus` for one job. The table reaches it through `pipelineWorkStatus`, which only adds "needs attention". The tree combines the same results with `folderWorkStatus` | One rule for "done", "failed" and "in progress" |
| F3 | `QuickScanFolderStatusCell` (both layouts) | **Not changed.** It shows the folder scan, which does not count for the folder status | The user confirmed that the color is not the scan |
| F4 | Some jobs done, others not started | Blue. Today it is gray, or amber when only image analysis is left | "In progress" is what the user approved. Gray then only means that nothing was started |
| F5 | One job failed for every file, another job worked | Green, and the tooltip names the failed files. Red only when no selected job has a single success | Approved rule, and what the tree does today |
| F6 | Amber | No longer used in the tree and the strip. It stays in the dashboard for "Needs attention" (rotated photos to review, transcripts without a search index) | Those are finished jobs with something to look at, not open work. The tree would need an extra query for them |
| F7 | Strip: jobs that are off | **Hidden.** The strip shows exactly the selected jobs that apply to the folder, in the fixed order | Smallest and cleanest. All numbers are one click away in the dashboard. A gray "off" entry would be a label without use |
| F8 | Strip: selected extra jobs | Same entry as the others: dot, name, percent only while in progress | No second look |
| F9 | Nothing selected | Allowed. The tree shows no marks, the strip shows only the photo and video counts, and the main process is not asked. The spinner of a running job stays | It is the way to turn the marks off. Do not fall back to the default |
| F10 | No scanned files for the selected jobs | **The thin gray square of today stays** (lead, 2026-12-26: approved is gray for not started, and a folder that was not scanned must stay visible as open). Tooltip "No scanned files for the selected jobs" | An empty folder and a folder that was not scanned look the same, because container folders never get a scan time (`metadata_scanned_at`), so the app cannot tell the two apart for every folder |
| F11 | New files that were not scanned yet | They are not in the counts, so a green folder stays green until the next scan | The color is not the scan. The dashboard card "Folder tree scan" shows it |
| F12 | A selected job that is switched off in Settings (for example speech to text) | It counts as open work | The user ticked it. Skipping it silently would make the folder look finished |
| F13 | Per library or per app? | **Per app**, in `folderScanning.folderStatusJobs` | Every setting except the folder list is shared. It is a choice about the display, like "Dashboard layout" |
| F14 | Where in Settings? | In "Folder scanning, file metadata and Geo-location", directly after "Dashboard layout", not advanced | It is about folders and six jobs, no longer about image analysis |
| F15 | Order and names | One order everywhere: AI search index, Face detection, Image analysis, Rotation, Speech to text, Geo-location | It is the order of the strip today |

### 2. Shared rules: `src/shared/folder-status.ts` (new)

Pure, no imports with side effects. `import type` from `./ipc` is allowed.

```ts
/** In display order. The ids are those of FolderSummaryCardId. */
export const FOLDER_STATUS_JOBS = ["semantic", "face", "photo", "rotation", "speech", "geo"] as const;
export type FolderStatusJobId = (typeof FOLDER_STATUS_JOBS)[number];
export const DEFAULT_FOLDER_STATUS_JOBS: readonly FolderStatusJobId[]; // semantic, face, photo

export interface JobProgress { done: number; failed: number; total: number }
/** Holds only the jobs that were asked for. A missing job is unknown, not finished. */
export type FolderStatusProgress = Partial<Record<FolderStatusJobId, JobProgress>>;

export type JobWorkStatus = "empty" | "notStarted" | "inProgress" | "failed" | "done";

export function jobWorkStatus(progress: JobProgress): JobWorkStatus;
export function folderWorkStatus(
  progress: FolderStatusProgress | undefined,
  jobs: readonly FolderStatusJobId[],
): JobWorkStatus | null; // null: not known yet

export function folderStatusProgressFromCoverage(coverage: FolderAiCoverageReport): Required<FolderStatusProgress>;
export function sanitizeFolderStatusJobs(value: unknown, legacyPendingTint: unknown): FolderStatusJobId[];
export function withFolderStatusJob(
  jobs: readonly FolderStatusJobId[], job: FolderStatusJobId, counts: boolean,
): FolderStatusJobId[]; // fixed order, no duplicates
```

`jobWorkStatus`, first match wins, `processed = min(done + failed, total)`: `total <= 0` → `empty`; `processed === 0` → `notStarted`; `processed < total` → `inProgress`; `done <= 0` → `failed`; else `done`. These are the first four rules of today's `pipelineWorkStatus`.

`folderWorkStatus`, first match wins:
1. no jobs selected → `empty`
2. progress undefined, or a selected job is missing in it → `null`
3. `applicable` = selected jobs whose status is not `empty`. None → `empty`
4. all `notStarted` → `notStarted`
5. any `notStarted` or `inProgress` → `inProgress`
6. all `failed` → `failed`
7. else `done`

`folderStatusProgressFromCoverage`: `done`, `failed`, `total` from `doneCount`, `failedCount`, `totalImages` of `semantic`, `face`, `photo`, `rotation` and `speech`. `geo` is `{ done: geo.locationDetails.doneCount, failed: 0, total: geo.locationDetails.totalWithGps }`. Location from the file path (LLM) does not count.

`sanitizeFolderStatusJobs`:
- `value` is an array → the known ids in it, in the fixed order. An empty array stays empty (F9).
- otherwise the setting was never stored: `legacyPendingTint` is `"green"` or `"gray"` (an older name of green) → the default without `photo`. Anything else → the default.

### 3. Renderer words and marks

`R/lib/work-status.ts`: `WorkStatus = JobWorkStatus | "attention"`. `pipelineWorkStatus` calls `jobWorkStatus({ done, failed, total })` and turns `done` into `attention` as today. `rollupWorkStatus` is deleted. Colors and words stay.

`UI_TEXT.folderStatusJobNames: Record<FolderStatusJobId, string>`: "AI search index", "Face detection", "Image analysis", "Rotation", "Speech to text", "Geo-location". Used by the setting, the strip and the tooltip.

`R/lib/folder-status-text.ts` (new):

```ts
/** Lines for the tooltip and for screen readers. Empty when there is nothing to say. */
export function folderStatusLines(args: {
  running: boolean;
  progress: FolderStatusProgress | undefined;
  jobs: readonly FolderStatusJobId[];
}): string[];
```

- First line: running → "Running". Else by status: `null` → "Loading status", `empty` → "No scanned files for the selected jobs", otherwise `workStatusLabel(status)` ("Not started", "In progress", "All failed", "Done").
- No jobs selected: only "Running" while a job runs, else no lines.
- Then one line per selected job that is open or has failed files, in the fixed order. Open: `Image analysis: 40 of 148`, with failed files `Image analysis: 40 of 148, 3 failed`. Not open but with failed files: `Image analysis: 3 failed`. The first number is the files that succeeded, as in the dashboard. Numbers with `formatGroupedInt`, failed files with `failedCountLabel`. A job that does not apply has no line.
- The tooltip joins the lines with `\n`, the description for screen readers with `. `.

`RC/FolderStatusMark.tsx` (new), moved out of `SidebarTree.tsx`:

```ts
export function FolderStatusMark(props: { running: boolean; status: JobWorkStatus | null }): ReactElement | null;
```

| State | Icon (lucide) | Class |
|---|---|---|
| running | `Loader2` spinning | `text-primary` |
| `null` (loading) | `Loader2` spinning | `text-muted-foreground` |
| `notStarted` | `Square` | `text-muted-foreground` |
| `inProgress` | `SquareMinus` | `text-primary` |
| `done` | `SquareCheck` | `text-success` |
| `failed` | `SquareX` | `text-destructive` |
| `empty` | `Square`, stroke 1.6 | `text-muted-foreground` |
| no jobs selected | no icon | – |

`SquareMinus` is the usual sign for "partly" in a checkbox and belongs to the same family. `SquareDot` was rejected, because its dot is 2px wide at this size. Folding uses arrows here, so the minus cannot be read as "fold". Size 16px like the arrow beside it (today 14px), stroke 2.1, `aria-hidden`. The box around it becomes `size-4`. The box carries `data-folder-status` with `running`, `loading` or the status, for tests.

In `TreeNode`:
- The box has `title` = the tooltip, or no `title` when there are no lines.
- The folder button keeps its `aria-label` (tests and P4 find folders by it) and gets `aria-describedby` = a `<span hidden id={useId()}>` with the description. No `aria-describedby` when there are no lines.
- The arrow button's `title` is only "Expand folder" or "Collapse folder". Today it repeats the status sentence, which would become several lines.

### 4. Counts for the tree: `electron/db/folder-status-progress.ts` (new)

```ts
export function getFolderStatusProgress(
  folderPaths: string[],
  jobs: readonly FolderStatusJobId[],
  options?: { libraryId?: string; includeVideosInFaceCoverage?: boolean },
): Record<string, FolderStatusProgress>;
```

It replaces `getFolderAiRollupsForPaths`. Counts are for the whole subtree. Every asked folder gets an entry for each selected job and for no other job, with zeros when it has no files. No folders or no jobs → `{}` without a query.

Up to three queries, each only when needed:

| Query | Runs when selected | Columns, only for selected jobs |
|---|---|---|
| Photos (today's query) | `semantic`, `face`, `photo` or `geo` | total, and done and failed per job. The join on `media_embeddings` only with `semantic`. `geo`: files with GPS, files with a place |
| Videos (today's second query) | `speech`, `geo`, or `face` with "Detect faces in video files" | total, done and failed of faces and speech, `geo` as above |
| Rotation (new) | `rotation` | see below |

`face` = photos plus videos (when they count), `geo` = photos plus videos, `speech` = videos only.

**Rotation** is stored only inside the JSON column `ai_metadata`. Its conditions must run **once per file**, before the files are matched with the folders:

```sql
WITH rotation AS MATERIALIZED (
  SELECT mi.source_path, CASE WHEN <done> THEN 1 ELSE 0 END AS done, CASE WHEN <failed> THEN 1 ELSE 0 END AS failed
  FROM media_items mi
  WHERE mi.library_id = ? AND mi.deleted_at IS NULL AND <image predicate>
)
SELECT fp.column1 AS folder_idx, COUNT(*) AS total, SUM(rotation.done) AS done, SUM(rotation.failed) AS failed
FROM (VALUES …) AS fp JOIN rotation ON rotation.source_path LIKE fp.column2 ESCAPE '~'
GROUP BY fp.column1
```

**Measured** on a made-up SQLite library of 58,000 photos and 2,000 videos with today's indexes, 41 folders in one call, `ai_metadata` of 3 and 12 KB per file, times in ms:

| Query | 3 KB | 12 KB |
|---|---|---|
| Photos today (faces, analysis, search) | 480 | 730 |
| Photos without the search join | 260 | 500 |
| Photos with geo-location added | 500 | 800 |
| Photos with rotation columns added to the same query | **1,430** | **6,290** |
| Rotation as its own query, once per file | 290 | 580 |
| Videos today (faces) | 170 | 70 |
| Videos with speech and geo-location added | 170 | 70 |

What follows from it:
- The default costs the same as today. Speech and geo-location are plain columns and cost almost nothing.
- Rotation must never be added to the photo query: the query runs in the main process and would block the app for seconds. As its own query it adds 0.3 to 0.6 seconds, only for users who select it.
- An index on the JSON expression did not help, because SQLite still computed it. A generated column with an index would need about 0.1 seconds, but also a migration. Not worth it for a job that is off by default.
- One query for all jobs was slower than today's two for the default.

**The same conditions as the dashboard.** Move the SQL conditions into `electron/db/folder-ai-job-sql.ts` (new) and use them in both places: `IMAGE_FILE_SQL`, `VIDEO_FILE_SQL`, `PHOTO_*`, `FACE_*`, `ROTATION_*`, `SPEECH_*` (each `DONE_SQL` and `FAILED_SQL`), `HAS_GPS_SQL`, `GPS_PLACE_SQL`, and `escapeLikePattern`, `separatorForFolderPath`. `folder-geo-coverage.ts` uses the two GPS conditions. Its own photo and video predicates stay as they are.

### 5. Transport, store and refresh

- `src/shared/ipc.ts`: channel `getFolderStatusProgress: "media:get-folder-status-progress"` and `DesktopApi.getFolderStatusProgress(folderPaths: string[], jobs: FolderStatusJobId[]): Promise<Record<string, FolderStatusProgress>>`. They replace `getFolderAiRollupsBatch` in PF.3.
- The renderer sends the jobs. The main process does not read them from the settings file: the file is written after the store changes, so a query right after a click would still see the old choice. The handler keeps only known ids.
- Store: `folderStatusProgressByPath: Record<string, FolderStatusProgress>` replaces `folderRollupByPath`.
- `refreshFolderAiRollups` becomes `refreshFolderStatusProgress(store)`. It reads the jobs from the store, does nothing without jobs, and drops an answer when the selected jobs changed since the call.
- **A changed setting**: a job turned off changes the marks at once (F1). For a job turned on, the counts are missing, so the folder shows the loading mark until the new counts arrive. They arrive without new code: the store change saves the settings, the main process sends `settingsSaved`, and `applyPersistedAppSettingsToStore` refreshes. "Reset to defaults" takes the same way. Do not add a second refresh to the action, it would run the query twice.
- **After a job**: today only photo, face, search, path and scan jobs refresh the tree. Rotation, speech and geo-location need it too. `queueFolderStatusRefresh(store)` in `ipc-binding-helpers.ts` waits 250 ms and joins calls, because a rotation job reports its end twice. The existing subscription on `lastAiPipelineCompletion` in `useDesktopIpcBindings.ts` calls it when the kind is `rotation`, `speech` or `geo` **and** that job is selected. `clearPendingRefreshTimers` clears its timer.
- **Folder summary cache**: no change. `folder_ai_summary_cache` and the in-memory snapshot store the counts of all jobs, never a status, so they stay right for any choice. The setting must **not** go into `buildFolderAiSummaryCacheFingerprint`, or every click would throw away all summaries. The counts of the tree are not cached.

### 6. Status strip

`R/lib/pipeline-strip-status.ts` is rewritten. `photoStripStatus` goes away.

```ts
export function stripJobs(args: {
  jobs: readonly FolderStatusJobId[];
  imagesCount: number;
  videosCount: number;
  facesInVideos: boolean;                     // faceDetectionSettings.detectFacesInVideoFiles
  progress: FolderStatusProgress | null;      // null while loading or on an error
}): FolderStatusJobId[];
```

- `semantic`, `photo`, `rotation`: with photos. `face`: with photos, or with videos when `facesInVideos`. `speech`: with videos. `geo`: only when the counts say that files have GPS.
- A folder with only videos now shows its jobs too. Today it shows none, while the tree has a mark for it.
- Each entry gets `jobWorkStatus`. `empty` counts as `notStarted`, as today: the files are on disk but not scanned yet.
- Shown as today: done only the green dot, not started only the empty circle, in progress the percent, all failed the words, failed files in red.
- The strip counts the files of the opened folder, the tree also its subfolders. That difference exists today and stays.
- It still loads `getFolderAiCoverage(folderPath, false)`, which has all jobs and is cached. A changed setting needs no new query.
- The tooltip of an entry uses the same name as the entry. "Analysis and data extraction" goes away here.

### 7. Setting

`RC/settings/FolderStatusJobsSetting.tsx` (new), `FolderStatusJobsSetting(props: { className: string }): ReactElement`: a `<fieldset>` with `<legend>` "Counts toward folder status", one line of text, and six checkboxes with their names in two columns (`grid gap-2 sm:grid-cols-2`). No icons, no colors, no help button. Text: "A folder gets a green check mark when these jobs are done. Jobs that do not apply to a folder are skipped."

It calls `setFolderStatusJob(store, job, counts)` in `R/actions/folder-dashboard-actions.ts`.

### 8. Stored settings

- **Migration** happens when the file is read (`readSettings`), without writing it back, as for all settings. Until the first save every read gives the same result. After it, `folderStatusJobs` is stored and the old key is ignored.
- **Old key**: `photoAnalysis.folderIconWhenPhotoAnalysisPending` leaves the types in PF.4. The next save drops it from the file. `storage.ts` still reads the raw value for the migration.
- **An older version reads the new file**: it does not know `folderStatusJobs` and finds no old key, so it uses amber. Nothing breaks. When it saves, it drops `folderStatusJobs`. After the next update the user gets the default again. Accepted: the choice is two clicks, and writing the old key forever is not worth it.
- **Libraries**: `writeSettingsLocked` puts only `libraryRoots` into the file of a library. The new setting needs nothing there.

### 9. Preview

Two parts, each shown **before** its commit: (1) the tree with its tooltip (PF.3), (2) the setting and the strip (PF.4).

1. The implementer does the step, leaves it uncommitted, runs the check and the captures (`pnpm run test:visual:capture`, `EMK_VISUAL_OUT_DIR` in the visual folder next to the worktree, `pf3` and `pf4`). "Before" is the last folder of PD.
2. The lead sends the listed pictures as pairs. A native tooltip is not in a screenshot, so the lead quotes its text for three folders.
3. The commit follows as recorded in the master plan's log: in auto-approved mode after the pictures were sent, otherwise after the user confirmed the part.

## Steps

### [x] PF.1 Status rules and the stored setting

No visible change.

- Files:
  - `src/shared/folder-status.ts` (create): everything of Design 2.
  - `src/shared/ipc.ts` (change): `FolderScanningSettings.folderStatusJobs: FolderStatusJobId[]` with a comment, default `[...DEFAULT_FOLDER_STATUS_JOBS]`.
  - `electron/storage.ts` (change): `sanitizeFolderScanningSettings(candidate, legacyPhotoAnalysis)` calls `sanitizeFolderStatusJobs`. Pass `parsed.photoAnalysis`, as `sanitizeWrongImageRotationDetectionSettings` does.
  - `R/hooks/useDesktopIpcBindings.ts` (change): the auto-save compares `folderStatusJobs.join("|")`. Without this line a change of only this setting is not saved.
  - `R/actions/folder-dashboard-actions.ts` (change): `setFolderStatusJob(store: DesktopStore, job: FolderStatusJobId, counts: boolean): void`.
  - `R/lib/work-status.ts` (change): `WorkStatus` and `pipelineWorkStatus` as in Design 3. `rollupWorkStatus` stays until PF.3.
- Tests:
  - `src/shared/folder-status.test.ts` (create). `jobWorkStatus`: no files, nothing processed, work left, one failed file and work left, all failed, some failed, all done, more processed than files. `folderWorkStatus`: no jobs selected, also without progress; undefined progress; a selected job missing; a job that is not selected is ignored, open or failed; jobs without files are skipped (speech without videos, geo-location without GPS); every job without files; all not started; one done and one not started → `inProgress`; one done and one partly done; one job all failed and one done → `done`; all jobs all failed → `failed`; finished with some failed files → `done`. `folderStatusProgressFromCoverage`: all six jobs, geo from GPS and not from the file path. `sanitizeFolderStatusJobs`: missing with `red`, `amber`, `green`, `gray`, `undefined` and a number as the old value; stored list wins over `green`; empty list stays empty; unknown ids, duplicates and wrong order; a string instead of a list. `withFolderStatusJob`: on, off, on twice, order.
  - `electron/storage.test.ts`: a file with only the old key, once with `green` and once with `red`; the result is the same on a second read and the file is not written; save and read an own choice and an empty one; a stored choice together with an old `green`.
  - `R/actions/folder-dashboard-actions.test.ts`: turns one job on and off and leaves the other settings alone; "Reset to defaults" restores the default and later changes do not change `DEFAULT_FOLDER_SCANNING_SETTINGS`.
  - `R/lib/work-status.test.ts`: the `pipelineWorkStatus` cases pass unchanged.
- Docs: none.
- Acceptance: the check passes. The app looks and works as before.
- Parallel: no

### [x] PF.2 Counts per job from the database

No visible change. The old query stays until PF.3.

- Files:
  - `electron/db/folder-ai-job-sql.ts` (create): the conditions of Design 4, moved without a change of their meaning.
  - `electron/db/folder-ai-coverage.ts`, `electron/db/folder-geo-coverage.ts` (change): use them.
  - `electron/db/folder-status-progress.ts` (create): `getFolderStatusProgress`, at most 200 lines, one function per query.
  - `src/shared/ipc.ts`, `electron/preload.ts`, `electron/ipc/folder-ai-summary-handlers.ts` (change): the new channel. The handler accepts only strings as paths and known ids as jobs, and reads `includeVideosInFaceCoverage` with `readFaceCoverageQueryOptions`.
- Tests:
  - `electron/db/folder-status-progress.test.ts` (create), on a real database with `node:sqlite` like `folder-ai-rollups.test.ts`. Add the columns for GPS, place, speech and `media_speech_chunks`, and insert with column names. Every case checks that `getFolderStatusProgress` gives the same counts and the same `folderWorkStatus` as `folderStatusProgressFromCoverage(getFolderAiCoverage({ recursive: true, … }))`:
    - the 14 cases of `folder-ai-rollups.test.ts` with their new status: only image analysis open → `inProgress`, everything else as before
    - rotation: done, failed, a failure after a success, a success after a failure, no `ai_metadata`
    - speech: done, failed, a silent video, a transcript without a search index (counts as done), a folder without videos
    - geo-location: GPS without a place, with a place from GPS, with a place from the file path only, a video with GPS, no GPS at all
    - faces with videos on and off
    - several folders at once, a subfolder, a deleted file, `%`, `_`, `~` and `'` in a folder name, a POSIX path
    - only the selected jobs are in the answer, zeros for a folder without files, `{}` without jobs and without folders
  - Same file, with a counting wrapper around `prepare`: only `speech` runs one query, `semantic` alone runs one, `rotation` alone runs one, the default with videos runs two, no jobs runs none, and `media_embeddings` is only read with `semantic`.
  - `electron/ipc/folder-ai-summary-handlers.test.ts`: unknown jobs and paths that are not strings are dropped.
  - `folder-ai-coverage-query.test.ts`, `folder-geo-coverage` and speech coverage tests pass unchanged.
- Docs: none.
- Acceptance: the check passes. By hand: start the app with a library that has photos and run `await window.desktopApi.getFolderStatusProgress([<root>], ["rotation","speech","geo"])` in the developer tools. The numbers equal those of the dashboard.
- Parallel: no

### [x] PF.3 Folder tree: marks and tooltip

Preview part 1 before the commit.

- Files:
  - `R/stores/desktop-slice.ts` (change): `folderStatusProgressByPath`.
  - `R/hooks/ipc-binding-helpers.ts` (change): `refreshFolderStatusProgress`, `queueFolderStatusRefresh`, the timer in `clearPendingRefreshTimers`.
  - `R/hooks/useDesktopIpcBindings.ts` (change): the refresh after rotation, speech and geo-location jobs.
  - `R/hooks/use-folder-tree-handlers.ts`, `R/lib/apply-persisted-app-settings.ts` (change): new function name.
  - `R/lib/folder-status-text.ts` (create), `R/lib/ui-text.ts` (change): job names, "Running", "Loading status", "No scanned files for the selected jobs".
  - `RC/FolderStatusMark.tsx` (create): Design 3.
  - `RC/SidebarTree.tsx` (change): uses both, reads `folderStatusJobs` from the store in `TreeNode`. `sidebarIconTitle` and `FolderSidebarStatusIcon` are deleted.
  - `R/App.tsx`, `RC/DesktopAppSidebar.tsx`, `RC/DesktopFoldersSidebarPanel.tsx` (change): prop `folderStatusProgressByPath`.
  - Delete what nothing uses any more: `getFolderAiRollupsForPaths`, `folderCoverageToSidebarRollup`, `isPipelineFinished`, `FolderAiSidebarRollup`, the old channel and its preload entry, `rollupWorkStatus`, `folder-ai-rollups.test.ts`, `folder-ai-coverage.test.ts` (only tests the deleted function; its cases are in `folder-status.test.ts`).
  - `tests/visual/folder-state-reports.ts`, `mock-folder-states.ts` (change): no `rollup` field. The mocked channel answers with `folderStatusProgressFromCoverage(coverage)`, computed in the test process, and returns only the asked jobs.
- Tests:
  - `R/lib/folder-status-text.test.ts` (create): each status; "Image analysis: 40 of 148"; with failed files; finished with failed files; a job that does not apply has no line; numbers above 999; running with and without open jobs; loading; no jobs.
  - `RC/FolderStatusMark.test.tsx` (create): icon and color per state. The four states not started, in progress, done and failed have four different icons. `empty` draws the thin square, no jobs selected draws nothing.
  - `RC/SidebarTree.menu.test.tsx` (change): replace the icon cases. The button's accessible name is only the folder name, its accessible description is "In progress. Image analysis: 40 of 148". Changing the selected jobs in the store changes the mark without new props. No jobs selected: no mark, no title, no description, but the spinner while a job runs. The arrow's title is "Expand folder".
  - `R/hooks/ipc-binding-helpers.test.ts` (change): waits for the database; sends the selected jobs; no call without jobs; an answer for an older choice is dropped; two queued refreshes make one call.
- Docs: in PF.5.
- Captures: `34-tree-states`, `45-folders-1024`, `67-tree-all-failed`, `03-folders-grid`. New in `capture-states.spec.ts`: `104-tree-extra-jobs` (all six jobs selected; set them with `saveSettings`). Wait for no spinner in the tree before the picture.
- Preview: `34-tree-states`, `67-tree-all-failed`, `104-tree-extra-jobs`, and the tooltip text of three folders.
- Acceptance: the check passes, `folder-browsing`, `navigation-rules` and `sidebar-navigation` specs pass. By hand with the built app: the four marks can be told apart in a gray picture; hover shows the lines; a finished rotation, speech or geo-location job updates the mark when that job is selected (select it with `saveSettings` in the developer tools); the row does not move when a mark appears or goes.
- Parallel: no

### [x] PF.4 The setting and the status strip

Preview part 2 before the commit.

- Files:
  - `RC/settings/FolderStatusJobsSetting.tsx` (create), `R/lib/ui-text.ts` (change): title and text of Design 7.
  - `RC/DesktopSettingsSection.tsx` (change): show it after `FolderDashboardLayoutSetting` with `OPTION_BOX_CLASS`. The disabled state of "Reset to defaults" of that section also compares `folderStatusJobs`. Remove the block "Image analysis pending — folder icon", its five texts and its line in the reset of image analysis.
  - `R/lib/pipeline-strip-status.ts` (rewrite), `RC/DesktopFolderAiPipelineStrip.tsx` (change): Design 6. Move `PipelineStripEntry` to `RC/PipelineStripEntry.tsx`, so that the strip stays readable. `folderAiPipelineStripLabel` becomes "AI job status for this folder without subfolders".
  - `R/App.tsx` (change): `aiPipelineStripRefreshKey` also contains the job id and time of `lastAiPipelineCompletion`, so that the strip updates after rotation, speech and geo-location jobs.
  - Delete `R/lib/photo-pending-folder-tint.ts` with its test, `PhotoPendingFolderIconTint`, `folderIconWhenPhotoAnalysisPending` in the settings type, its default, `sanitizePhotoPendingTint` and its line in the auto-save. `storage.ts` keeps reading the raw old value for the migration.
- Tests:
  - `RC/settings/FolderStatusJobsSetting.test.tsx` (create): a group with the title as its name; six checkboxes in the fixed order; the default; a click changes the store; all can be turned off.
  - `R/lib/pipeline-strip-status.test.ts` (rewrite): photos only, videos only with faces in videos on and off, both, geo-location without counts, without GPS and with GPS, jobs that are off, no jobs, nothing in the folder.
  - `RC/DesktopFolderAiPipelineStrip.test.tsx` (change): drop the color cases of the old setting. Image analysis as the only open job is `inProgress` with "40%". Off jobs are hidden. Selected extra jobs show. A transcript without a search index and rotated photos to review are `done`, not `attention`. A changed setting makes no second call. The mocked report now needs all six jobs.
  - `electron/storage.test.ts`: after a save the file has no `folderIconWhenPhotoAnalysisPending`.
- Docs: in PF.5.
- Captures: `31-settings`, `32-settings-open`, `46-settings-1024`, `35-strip-failed`. New: `105-folder-status-setting` (the section open, scrolled to the setting), `106-strip-extra-jobs` (all six jobs, also at 1024x720).
- Preview: `105`, `106`, `35`, `32`.
- Acceptance: the check passes, `settings`, `folder-dashboard-layout`, `folder-browsing` and `folder-media-kind-filter` specs pass. `grep -rn "PhotoPending\|folderIconWhen"` in `src`, `electron` and `tests` finds only the migration and its tests. By hand: turn image analysis off, and a folder where only that is open turns green at once; turn it on again, and it is blue after a moment; restart, and the choice is kept; Tab reaches every checkbox with a visible focus mark; six jobs at 1024px wrap to a second line without covering "Dashboard".
- Parallel: no

### [x] PF.5 E2E and docs

- Files:
  - `tests/e2e/folder-status-checklist.spec.ts` (create), without AI models:
    1. Add and scan a folder with photos. Its mark has `data-folder-status="notStarted"`, the button's description contains "Image analysis: 0 of".
    2. In Settings select only "Speech to text". The mark is `empty`, because the folder has no videos, and the strip shows no job.
    3. Replace the handler of `media:get-folder-status-progress` with fixed counts for the asked jobs: search and faces done, 40 of 148 for image analysis. Restore the default. The mark is `inProgress`, the description is "In progress. Image analysis: 40 of 148". Turn image analysis off: `done`.
    4. Turn all jobs off. No mark. Restart the app: the choice is kept.
  - `tests/e2e/fixtures/folder-status.ts` (create): `setFolderStatusJobs(page: Page, names: string[]): Promise<void>` and `folderStatusMark(page: Page, folderName: string): Locator`. Like `chooseDashboardLayout`, it uses the Settings page as a user does.
  - `package.json`: add the spec to `test:e2e:ci-smoke`.
- Docs:
  - `docs/PRODUCT-FEATURES/08-insights-and-library-health/04-failed-files-and-folder-status.md`: summary, scope, F-08-04.2 and .4, J-08-04-2, the screens and states tables, BR-3, BR-4, BR-5 and BR-7, settings, data, the channel, tests, `source_of_truth`. State F4, F9, F10, F11 and F12, and that a photo with GPS but without a known place stays open.
  - `docs/PRODUCT-FEATURES/01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md`: the states table, the note about the chevron title, BR-9, BR-10, settings, tests.
  - `docs/PRODUCT-FEATURES/01-library-browsing-and-media-viewer/02-folder-media-browsing.md`: the strip.
  - `docs/PRODUCT-FEATURES/03-ai-image-analysis/01-ai-image-analysis.md` and its `README.md`: remove the old setting.
  - `docs/PRODUCT-FEATURES/08-insights-and-library-health/README.md`: glossary line, settings, tests. `01-folder-ai-analysis-dashboard/business-rules.md` BR-14: the tree uses face counts with videos only when face detection is selected. `ux-screens.md`: the strip is for direct files, not only photos.
  - `docs/PRODUCT-FEATURES/11-settings-and-configuration/02-settings-ownership-index.md`: a line for "Counts toward folder status" (F-08-04).
  - `apps/desktop-media/AGENTS.md` (Status): rules in `src/shared/folder-status.ts`, `FolderStatusMark` and `StatusDot`, amber only in the dashboard, and that rotation is read once per file. The same in `.cursor/rules/desktop-media.mdc`, one line.
- Tests: the new spec, and all E2E specs except `face-detection-perf-diagnostic.spec.ts`, which reads private photos under fixed paths and must never run here.
- Acceptance: the check passes. The full E2E suite has no failure that is not in the list. `grep -rn "Image analysis pending\|pending-analysis\|rollup" docs/PRODUCT-FEATURES` finds nothing about the old setting. The captures equal those of PF.4.
- Parallel: no

## Risks and edge cases

- **The query blocks the main process.** With 60,000 files it takes about 0.6 to 0.8 seconds today, on every finished job, unfolded folder and saved setting. This phase does not change that for the default. Rotation adds up to 0.6 seconds. Making the refresh cheaper is separate work.
- **Geo-location can stay open forever**: a photo with GPS for which the place lookup finds nothing never counts as done, and there is no failed state. The dashboard counts it the same way. The job is off by default.
- **A changed default look**: folders where only image analysis is open turn from amber to blue, and folders with some finished jobs from gray to blue. Both follow from the approved colors. Say it with the pictures.
- **A tooltip needs a mouse.** Keyboard users hear the description, but do not see it. The dashboard shows the same numbers.
- **`saveSettings` from outside the UI** (tests) sends the raw object back to the store. Always start from `getSettings()`, or `folderStatusJobs` is missing.
- **P4** moves the tree into the shared panel. Its `hidden` description and `useId` work there. Check again that the button's name is only the folder name.

## Deviations from the master plan

1. **Steps cut differently.** Master plan: PF.1 setting, PF.2 status, PF.3 tooltip, PF.4 preview, docs and E2E. Here: PF.1 rules and stored setting, PF.2 database, PF.3 tree with tooltip, PF.4 setting and strip, PF.5 E2E and docs. The scope is the same. Each commit works on its own.
2. **Two previews instead of one**: the tree in PF.3, the setting and the strip in PF.4.
3. **Shapes added**: in progress gets its own icon. This closes the open point of the PD review.
4. **The strip also shows jobs for a folder with only videos**, and updates after rotation, speech and geo-location jobs. Without this it would disagree with the tree.
5. **The setting moves** from the image analysis section to the folder section.
6. **`FolderStatusMark` has two more props**, `hasJobs` and `title`, and draws its own box of 16px. No selected job and no scanned files both give `empty`, but only the second one draws the thin square (F10). The box stays, so that the folder name does not move.
7. **The strip drops a late answer** for a folder that is no longer open. It keeps the counts together with their folder, because geo-location appears only when the counts say so. Without this, the jobs of the last folder could show for a moment.
8. **`tests/e2e/settings.spec.ts` opens "Face detection" by its section header**, because the new checkbox has the same text.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Round 1** (2026-12-26), all fixed in the commit "PF.fix":
- **Blocking**: only the first speech or geo-location run of a session updated the tree, the strip and the dashboard, because presets use fixed job ids. Finished jobs are now remembered by bundle and job. Each one gives its own signal, the oldest first. The dashboard subscribes to the store, because React shows only the last of several signals in one tick.
- **Nits**: a failed status query is logged, and the folder shows no mark with "Status not available" instead of an endless spinner. A file with broken `ai_metadata` counts as open for rotation and no longer breaks the other jobs. The dashboard still fails for such a file, as before this phase. Settings are written in the order of the saves (`electron/ipc/save-settings-handler.ts`). The answer for the tree uses the paths as asked. `preload.ts` has its CRLF line endings again. The comment in `folder-ai-job-sql.ts` names the geo-location exception. An unused text is gone.
- **Tests added**: the refresh after a finished job, two jobs in one tick on the dashboard, and the late answer in the strip.
- **While merging dev** (library switching, PR 87): a save is written at once and the GPU is detected afterwards. Before, a setting changed right before the restart could be lost.

**Round 2** (2026-12-26), fixed in the second "PF.fix" commit:
- **Blocking**: the merge had skipped the broadcast of an older save. The window counts one broadcast per save, so it ignored all later ones. Every save is sent again.
- **Nits**: a refresh that waits while another folder is opened no longer loads the old folder into the new dashboard, and "Status not available" ends with the next try.
