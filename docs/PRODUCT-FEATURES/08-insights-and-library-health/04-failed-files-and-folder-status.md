---
id: F-08-04
module: 08-insights-and-library-health
title: Failed files & folder status
status: shipped
last_reviewed: 2026-12-26
source_of_truth:
  - apps/desktop-media/src/renderer/components/DesktopFolderAiFailedList.tsx
  - apps/desktop-media/electron/ipc/folder-ai-summary-handlers.ts
  - apps/desktop-media/src/shared/folder-status.ts
  - apps/desktop-media/electron/db/folder-status-progress.ts
  - apps/desktop-media/src/renderer/components/FolderStatusMark.tsx
  - apps/desktop-media/src/renderer/lib/folder-status-text.ts
  - apps/desktop-media/src/renderer/components/settings/FolderStatusJobsSetting.tsx
  - apps/desktop-media/src/renderer/components/DesktopFolderAiPipelineStrip.tsx
related:
  - F-08-01
  - F-01-01
  - F-03-01
  - F-09-02
---

# Failed files & folder status

> See which files a pipeline could not process, and read folder health from the marks
> in the sidebar without opening the dashboard.

## 1. Summary

When image analysis, face detection or search indexing records a failure newer than any later
success, the dashboard and Subfolders table show a failed count. Clicking it opens **Folder AI
failed files**: thumbnail, name, path, resolution and the error text. The list is for inspection;
retry means running the pipeline again from the dashboard or folder menu.

Separately, every folder row carries a small mark (or spinner) for the AI jobs in its **subtree**.
The user chooses which jobs count in **Counts toward folder status**: AI search index, face detection
and image analysis by default, and also rotation, speech to text and geo-location. Each state has its
own shape and color, and the tooltip names the jobs that are still open.

## 2. User stories

- **As someone whose analysis stopped on a handful of files** I want those files named,
  **so that** I can open them on disk or skip them.
- **As a browsing user** I want the folder tree to show remaining AI work, **so that** I know
  where to run the next pipeline.
- **As someone who does not use every AI job** I want to choose which jobs count, **so that** a
  folder can become green without the jobs I skip.

## 3. Scope

**In scope**

- Failed-files list for photo, face and search-index pipelines
- Folder marks in the sidebar with their tooltip
- The choice of the jobs that count toward the folder status
- The status line above the grid, which shows the same jobs

**Out of scope**

- Dashboard cards and Play — [Folder AI analysis dashboard](01-folder-ai-analysis-dashboard/README.md)
- Scan-card "files to add/update" (catalog freshness, not pipeline failure)

**Handled elsewhere**

| Concern | Owned by |
|---|---|
| Folder tree structure | [Library roots & folder tree](../01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md) |
| Why a pipeline failed | The module that ran it (M-03, M-04, M-05) |
| Dock error lines on a running job | [Progress dock](../09-background-processing/02-progress-dock.md) |

## 4. Sub-features

| ID | Sub-feature | What the user gets | Status |
|---|---|---|---|
| F-08-04.1 | Failed-files list | Per-pipeline, per-folder (recursive flag from the cell) | shipped |
| F-08-04.2 | Folder mark | Done, in progress, not started, all failed or no scanned files, with a tooltip that names the open jobs | shipped |
| F-08-04.3 | In-progress spinner | The mark becomes a spinner while a job is in progress for that folder | shipped |
| F-08-04.4 | Choice of jobs | Six checkboxes in Settings. It also decides which jobs the status line above the grid shows | shipped |

## 5. User journeys

### J-08-04-1 — Open failed files

**Trigger:** the user clicks a failed count in the dashboard or Subfolders AI table.
**Preconditions:** that pipeline has `failedCount` > 0.

1. The tabs give way to the heading **Folder AI failed files**; a line below it names the pipeline
   and the folder. The title in the top bar does not change.
2. Rows list each still-failed file. Broken thumbnails hide themselves.
3. **Back to summary** returns to the dashboard.

**Outcome:** the user knows which paths failed and the stored error.

**Alternate paths**

- Empty after a race with a retry → **No failed files found for this selection.**

**Failure paths**

- Load error → **Could not load failed files list.**

### J-08-04-2 — Read the tree at a glance

**Trigger:** the user looks at Folders in the sidebar.
**Preconditions:** the counts have loaded for visible rows.

1. Thin gray square: no scanned files for the selected jobs in the subtree.
2. Gray square: no selected job was started.
3. Blue square with a line: work is left. This is also the state when some jobs are done and others
   were not started.
4. Green square with a check: every selected job tried every file, also when some files failed.
5. Red crossed square: every file failed in every selected job.
6. Spinner: blue while a job is in progress for that folder, gray while the counts load.
7. No mark: the user turned all jobs off. The spinner of a running job still shows.

The tooltip starts with the state. Then follows one line for each job with open or failed files, for
example "Image analysis: 40 of 148, 3 failed". Screen readers hear the same text as the description of
the row.

**Outcome:** the user picks a folder that still needs work.

## 6. Screens & UX

| Screen / view | How the user gets there | Key elements | Component |
|---|---|---|---|
| Failed list | Failed count control | Thumb, name, path, resolution, error | `apps/desktop-media/src/renderer/components/DesktopFolderAiFailedList.tsx` |
| Failed count cell | Subfolders table | Small red **n failed** beside the status; tooltip **Failed: typically corrupt file** | `apps/desktop-media/src/renderer/components/DesktopFolderAiPipelineStatusCell.tsx` |
| Folder mark | Folders sidebar | Mark or spinner; the tooltip names the state and the open jobs | `apps/desktop-media/src/renderer/components/FolderStatusMark.tsx` |
| **Counts toward folder status** | Settings → Folder scanning, file metadata and Geo-location | Six checkboxes | `apps/desktop-media/src/renderer/components/settings/FolderStatusJobsSetting.tsx` |
| Analysis strip | Row below the top bar of a folder | One line: camera and video icon with a count, then a dot, name and percent for each selected job that applies to the files of the folder (only an empty circle and the name when it has not started), with a red **n failed** when files failed | `apps/desktop-media/src/renderer/components/DesktopFolderAiPipelineStrip.tsx` |

**States**

| State | What the user sees |
|---|---|
| List loading | Centre spinner |
| Missing resolution | **Resolution: -** |
| Job without files (speech to text in a folder without videos) | Skipped: no line in the tooltip, no entry in the status line |
| No job selected | No mark in the tree and only the photo and video counts above the grid |

**UX notes** — The mark is for the folder with its subfolders. The Analysis strip is for the files
directly in the opened folder, so the two can differ. Failed files count as finished in the tree, as in
the dashboard. The tooltip shows how many failed.

## 7. Business rules

| ID | Rule | Why it exists | Defined in |
|---|---|---|---|
| BR-1 | A photo/face failure is listed only if `failed_at` is set and is newer than or equal to any success timestamp (or there is no success). | A later successful retry must drop the file from the list. | `folder-ai-summary-handlers.ts` |
| BR-2 | Search-index failures are embedding rows with status `failed` for the current vision model. | Indexing lives on embeddings, not `photo_analysis_failed_at`. | Same |
| BR-3 | Only the selected jobs count, and a selected job without files in the subtree is skipped. A selected job that is turned off in Settings, for example speech to text, still counts as open work. | The user decides what "done" means. Skipping a job silently would make the folder look finished. | `apps/desktop-media/src/shared/folder-status.ts` |
| BR-4 | Some jobs done and others not started is "in progress". "Not started" means that no selected job was started. | Gray then has one meaning only. | Same |
| BR-5 | Geo-location counts files with GPS and their place. A place from the file path does not count, and a photo whose place cannot be found stays open. | The dashboard counts the same way. The job is off by default. | `apps/desktop-media/electron/db/folder-ai-job-sql.ts` |
| BR-6 | Native tooltip on failed counts: typically a corrupt file. | Sets expectation without opening the list. | `UI_TEXT.folderAiSummaryStatusFailedCorrupt` |
| BR-7 | A failed file counts as finished. A folder is `failed` only when every file failed in every selected job. | One corrupt file must not keep a folder blue forever. | `apps/desktop-media/src/shared/folder-status.ts` |
| BR-8 | Files that were not scanned yet are not in the counts, so a green folder stays green until the next scan. | The mark is about AI jobs. The dashboard card **Folder tree scan** shows new files. | `apps/desktop-media/electron/db/folder-status-progress.ts` |

## 8. Settings & defaults

| Setting (UI label) | Default | Effect | Advanced? |
|---|---|---|---|
| Counts toward folder status | AI search index, Face detection, Image analysis | Which jobs the folder marks and the status line above the grid use. Rotation, Speech to text and Geo-location are off. All can be off | No |

`apps/desktop-media/src/shared/ipc.ts` (`folderStatusJobs`). Older versions had a color for open image
analysis instead. Green there meant that image analysis does not matter, so for these users image
analysis starts turned off.

## 9. Data & persistence

| Data | Where | User-visible meaning |
|---|---|---|
| `photo_analysis_failed_at` / `_error` | `media_items` | Image analysis failures |
| Face failure columns | `media_items` | Face detection failures |
| Embedding `last_error` / `failed` | `media_embeddings` | Search index failures |
| Selected jobs | Folder scanning settings | Survives restart, the same for all libraries |

## 10. Dependencies & failure modes

| Depends on | Needed for | What the user sees if unavailable |
|---|---|---|
| Catalog failure timestamps | List rows | Empty list |
| File readable at path | Thumbnail | Image hidden, text remains |

## 11. Automatable actions & API surface

| Action / channel | Parameters | Intent |
|---|---|---|
| `media:get-folder-ai-failed-files` | `folderPath`, pipeline (`photo` / `face` / semantic), recursive | Load the list |
| `media:get-folder-status-progress` | folder paths, jobs | Counts per job for the folder marks |
| `setFolderStatusJob` | job, counts | Turn one job on or off |

No retry action — re-run the pipeline via F-08-01 or folder menus.

## 12. Quality & test coverage

| Type | Test | Covers |
|---|---|---|
| Unit | `apps/desktop-media/src/shared/folder-status.test.ts` | Status from the counts of the selected jobs, and the stored choice |
| Unit | `apps/desktop-media/electron/db/folder-status-progress.test.ts` | Tree and dashboard have the same counts for every job, on a real database |
| Unit | `apps/desktop-media/src/renderer/lib/folder-status-text.test.ts` | Tooltip lines |
| Unit | `apps/desktop-media/src/renderer/lib/pipeline-strip-status.test.ts` | Which jobs the status line shows |
| Component | `apps/desktop-media/src/renderer/components/FolderStatusMark.test.tsx`, `SidebarTree.menu.test.tsx`, `settings/FolderStatusJobsSetting.test.tsx`, `DesktopFolderAiPipelineStrip.test.tsx` | Marks, description of the row, setting and status line |
| E2E | `apps/desktop-media/tests/e2e/folder-status-checklist.spec.ts` | The setting changes the mark and the status line, and survives a restart |
| E2E | `apps/desktop-media/tests/e2e/folder-ai-summary.spec.ts` | Dashboard including failed-adjacent coverage |

**Coverage gaps:** failed-files list has no dedicated E2E; catalog-change amber outline from older
UX notes is not implemented on `SidebarTree.tsx`.

## 13. Known limitations & open questions

- **Limitation:** the list has no Retry, Show in Explorer, or open-in-viewer control.
- **Limitation:** failed files show in the tooltip, not in the mark itself.
- **Limitation:** the tooltip needs a mouse. Screen readers hear the same text, but keyboard users do not see it.
- **Contradiction with older docs:** `FOLDER-ANALYTICS-MENU-UX.md` §7.2 describes an amber
  outline on folders after a scan created/updated rows (`foldersWithCatalogChanges`). Current
  code uses `foldersTouched` only to refresh an open dashboard, not to outline rows.
- **Open question:** whether scan-failed files (metadata scan `filesFailed`) should appear on
  this list; today they do not — only AI pipeline failures.

## 14. References

- Module: [Insights & Library Health](README.md)
- [Folder AI analysis dashboard](01-folder-ai-analysis-dashboard/README.md)
- [Library roots & folder tree](../01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md)
