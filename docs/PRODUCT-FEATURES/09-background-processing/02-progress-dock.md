---
id: F-09-02
module: 09-background-processing
title: Progress dock
status: shipped
last_reviewed: 2026-12-26
source_of_truth:
  - apps/desktop-media/src/renderer/components/DesktopProgressDock.tsx
  - apps/desktop-media/src/renderer/components/progress-dock/
  - apps/desktop-media/src/renderer/stores/pipeline-queue-slice.ts
related:
  - F-09-01
  - F-09-03
  - F-01-03
---

# Progress dock

> A collapsible **Background operations** strip at the bottom of the window that lists what is
> running, waiting and recently finished.

## 1. Summary

The dock is the only user-facing progress panel in the desktop app. It shows central-queue
bundle cards (running, **Queued (n)**, **Completed (n)**) and, during migration, still shows
legacy cards for metadata scan, image analysis, face detection, search indexing, rotation,
geocoder download, face clustering, similar-face counts and description-embedding backfill. The
header reads **Background operations**, with a spinner while anything is running, and chevrons
to collapse or expand. The dock hides while the media viewer is open so a slideshow is not
covered; jobs are unaffected.

Zustand `BottomPanelSlice` is composed into the desktop store but **is not rendered**. Do not
treat `packages/media-store` `BottomPanel` as the shipped UI.

## 2. User stories

- **As someone who started a long job** I want a persistent place to watch counts, **so that** I
  do not have to stay on the folder I started from.
- **As someone doing a slideshow** I want the dock out of the way, **so that** the viewer is
  full screen.
- **As someone with finished jobs** I want a short completed list I can hide, **so that** the
  dock does not grow forever.

## 3. Scope

**In scope**

- Visibility, collapse, header, queue cards, completed section (first three recent bundles)
- Coexistence with legacy feature cards
- Hide when the viewer is open

**Out of scope**

- Cancel and Time left rules — [Cancellation & ETA](03-cancellation-and-eta.md)
- Scheduling — [Pipeline queue](01-pipeline-queue.md)

**Handled elsewhere**

| Concern | Owned by |
|---|---|
| Auto-hide of a no-op metadata scan | [Folder scan](../02-catalog-and-metadata/01-folder-scan-and-catalog/README.md) and `BOTTOM-APP-PANEL-UX.md` |
| Viewer overlay | [Media viewer](../01-library-browsing-and-media-viewer/03-media-viewer-and-slideshow.md) |

## 4. Sub-features

| ID | Sub-feature | What the user gets | Status |
|---|---|---|---|
| F-09-02.1 | Header | **Background operations**, expand/collapse | shipped |
| F-09-02.2 | Queue columns | Running cards, Queued group, Completed disclosure | shipped |
| F-09-02.3 | Legacy cards | Older per-pipeline cards still appear when those jobs run | shipped |
| F-09-02.4 | Viewer hide | Dock unmounts while the viewer is open | shipped |
| F-09-02.5 | Auto-expand | Starting work from menus expands a collapsed dock | shipped |

## 5. User journeys

### J-09-02-1 — Watch a job

**Trigger:** a pipeline is enqueued.
**Preconditions:** the viewer is closed.

1. If the dock was collapsed, it expands (`setProgressPanelCollapsed(false)` from start
   handlers).
2. A running card shows the display name, counts and a progress bar (minimum visible 2% while
   running at 0%).
3. Multi-job bundles prefix **k/n:** on the title and show a job breadcrumb.

**Outcome:** the user can name what is happening without opening Insights.

### J-09-02-2 — Collapse and return

**Trigger:** the user presses the collapse control.

1. The dock shrinks to the header strip; work continues.
2. Expand restores the cards.

**Outcome:** more room for the grid without cancelling anything.

### J-09-02-3 — Open the viewer

**Trigger:** the user opens a photo.

1. The dock is not shown (`shouldShow` is false when `viewerOpen`).
2. Closing the viewer shows the dock again if cards still qualify.

**Outcome:** presentation is unobstructed; Background operations resume visually afterwards.

## 6. Screens & UX

| Screen / view | How the user gets there | Key elements | Component |
|---|---|---|---|
| Dock | Any qualifying job or recent bundle | Header, cards | `DesktopProgressDock.tsx` |
| Header | Always when dock shown | Title, optional **Run pipelines** (test flag), collapse | `progress-dock/ProgressDockHeader.tsx` |
| Queue cards | Scheduler snapshot | Running / Queued / Completed | `progress-dock/PipelineQueueCards.tsx` |
| Legacy cards | Older IPC progress | Scan, analysis, faces, index, rotation, … | `progress-dock/ProgressDockCards.tsx` |

**States**

| State | What the user sees |
|---|---|
| Nothing running or recent | Dock not shown (unless test **Run pipelines** idle strip) |
| Queued only | **Queued (n)** section; no progress bar on those rows |
| Completed | Collapsed **Completed (n)**; geocoder success can force the section open |
| Idle test UI | `EMK_E2E_RUN_PIPELINES_UI=1` shows an idle strip with **Run pipelines** |

**UX notes**

- Completed queue cards: at most three bundles plus an optional geocoder-recent card.
- Dismissed recent bundle ids stay dismissed for the session (`dismissedRecentBundleIds`).
- `aria-label` of the dock is **Background operations**.
- The dock takes its own space below the page. The page gets shorter when the dock opens or grows, so its last row can always be scrolled into view.
- The bar is blue while a job runs and green when it is finished. It is amber when work is left because the job was stopped. It is red only when the job itself or every file failed. Some failed files leave the bar green, and **Failed: N** is red beside the counts.
- Face-detection queue cards count the tree before detection. The folder step reads **Counting images and videos. Folders: X / Y**.
  A mixed run uses two bars. The line above the image bar is `Images X / Y | with faces: A`. The line above the video bar is `Videos X / Y | with faces: B`. **Failed** is appended when files fail. Each pipe has three characters of padding on both sides. The old combined **Processed** line is hidden while both bars are showing. Progress lines do not show **Skipped**. The ratio is work finished in this run versus work still to do. Files already processed before the run are left out of that total.
  A photo-only or video-only run keeps one bar and the **Processed** line: photo icon `X / Y | with faces: A`, or the video group alone.
  Other pipeline **Processed** lines use the same pipe between clauses, for example folder tree scan `Processed: X / Y | New: N | Updated: N`. The pipe is its own element with padding of three characters on each side, because the UI collapses repeated spaces in a text line down to one.
  The dock does not show a raw detected-face total.
  Time left resets when the job moves from the image phase to the video phase.
  A running queue card shows **Running** and **Time left** on two rows under the right side of the bar. **Running** counts from the job start. **Time left** counts down between progress updates.
- A running queue card never fills its primary bar to 100%. While the job is still running and the count is already `total / total`, the bar shows 99%. The bar reaches 100% only on the **Completed** card.
- The file line is `Processing: <file name>`. For a face-detection video, once sampled frames are known, it adds the finished-frame share, for example `Processing: holiday.mp4 (20%)`. The line stays present while the next file is already named, so the card does not collapse between files. It disappears only when the pipeline stops reporting a current file.
- Video speech to text uses that same file line, but the percent is Whisper's chunk progress, not a frame counter. See BR-6. A short clip with no **(N%)** while it runs is expected. The job bar counts only videos that still need transcription.
- After face-detection files are done, a second bar can show post-processing that is not part of the current file. **Embedding remaining faces** counts source images that still need an embedding (`3 / 40`, one tick per image). **Refreshing people suggestions** then reuses that bar and counts person tags (`2 / 15`). The primary bar stays at 99% until the job finishes. Time left follows the second bar. If neither step has work, the second bar never appears.

## 7. Business rules

| ID | Rule | Why it exists | Defined in |
|---|---|---|---|
| BR-1 | The dock shows when the viewer is closed and either a legacy card qualifies or the pipeline snapshot has running, queued or recent bundles (or a recent geocoder completion). | Empty chrome is noise; silent jobs are worse. | `DesktopProgressDock.tsx` |
| BR-2 | Collapse state is React local state on the app shell, not `BottomPanelSlice`. | Desktop owns this panel. | `App.tsx` `progressPanelCollapsed` |
| BR-3 | Starting user-owned jobs expands the dock. | The user just asked for work and should see it. | Various `setProgressPanelCollapsed(false)` handlers |
| BR-4 | Queue UI shows at most three recent bundles even though the scheduler keeps 20. | Keep the completed list short. | `PipelineQueueCards.tsx` |
| BR-5 | A running card shows **Processing: &lt;file name&gt;** when the pipeline reports `details.currentFile` (AI image analysis, face detection, AI search index, video speech to text). Face-detection videos append **(N%)** from sampled frames. While a heavy model is loading (`details.loadingModel` and `loadingModelSlow`), the card hides file counts, the current file, **Running**, and **Time left**, and shows **Loading {model}** under the bar plus **It may take about a minute**. A light load omits the minute line. After the model is ready, file rows return. Speech file percent is BR-6. **Time left** for speech follows audio length, not the video count. A running primary bar never shows 100%. | Per-file work can take minutes; the user needs to see it is not stuck, and a full bar means the job is finished. A heavy model load has no file to name yet. | `PipelineBundleCard.tsx`, `pipeline-progress-copy.ts`, `running-queue-progress-percent.ts`, `pipeline-time-estimate.ts` |
| BR-6 | Video speech to text shows two steps on the current file. Step 1 is **Transcribing: file (N%)** when `whisper-cli` prints a progress line. A short clip often jumps to **100%** when that file’s audio finishes. Step 2 then replaces that line with **Embedding for search: file (loading model)** and **Embedding for search: file (chunk/total)** while Qwen3-Embedding stores the transcript. **100%** is the end of transcription, not the end of the file. The job bar counts videos that still need transcription. Model downloads use the title **AI model download - Video speech (Whisper large-v3-turbo)** or **AI model download - Text embedding (Qwen3-Embedding-0.6B)**. | Whisper has no finer progress inside one chunk, and search embedding is a separate step on the same file. Naming the model in the download title tells speech and text embedding apart. | `run-whisper-cli.ts`, `video-speech-to-text.ts`, `speech-file-progress.ts`, `ai-model-download-labels.ts` |

## 8. Settings & defaults

None — collapse is session UI state, not a saved setting.

## 9. Data & persistence

Queue arrays live in `pipeline-queue-slice.ts` and reset on process restart. Collapse does not
persist. Dismissed completed cards do not persist.

## 10. Dependencies & failure modes

| Depends on | Needed for | What the user sees if unavailable |
|---|---|---|
| Scheduler snapshots | Queue cards | Legacy cards may still show for older IPC jobs |
| Viewer state | Hide/show | Dock could overlap the viewer if `viewerOpen` were wrong |

## 11. Automatable actions & API surface

| Action / channel | Parameters | Intent |
|---|---|---|
| `setPipelineQueueSnapshot` / `patchJobProgress` | snapshot / progress | Drive cards |
| `dismissRecentBundle` | `bundleId` | Hide a completed card |
| Collapse toggle | boolean | Header chevron |

No IPC to collapse; it is renderer-only.

## 12. Quality & test coverage

| Type | Test | Covers |
|---|---|---|
| E2E | `apps/desktop-media/tests/e2e/pipeline-orchestration.spec.ts` | Bundle appears; completed section |
| E2E | `apps/desktop-media/tests/e2e/progress-dock-layout.spec.ts` | Folders, albums and People end above the dock: open, growing, collapsed |
| Unit | `apps/desktop-media/src/renderer/stores/pipeline-queue-slice.test.ts` | Snapshot and dismiss |
| Unit | `apps/desktop-media/src/renderer/lib/pipeline-queue-progress-stats.test.ts` | Card stat lines, including face image/video copy |

**Coverage gaps:** viewer-hide has no dedicated E2E in the files listed for this
module.

## 13. Known limitations & open questions

- **Limitation:** two card systems (legacy + queue) can show related work twice during
  migration.
- **Limitation:** queued bundles cannot be removed from the dock (IPC exists, no **X**).
- **Limitation:** **Run pipelines** is not a supported product entry point.
- **Limitation:** Speech-to-text file percent follows Whisper chunks (BR-6). Do not treat a short clip that never shows **(N%)** as a progress bug.

## 14. References

- Module: [Background Processing](README.md)
- [Pipeline queue](01-pipeline-queue.md)
