# Folder AI analysis dashboard — screens & UX

Screens for [F-08-01](README.md).

## Screens

| Screen / view | How the user gets there | Key elements | Component |
|---|---|---|---|
| Summary dashboard | Folder ⋮ **AI analysis dashboard**; Insights hub; empty-folder auto-open; Analysis strip **Analysis** | Title, path, **Updated … ago** when the summary is stored, Refresh, Close; Images/Videos; File scan and metadata; Images and videos: Face detection and recognition; Images: pipeline cards; Videos: speech to text, without voice, language count, and in details two equal columns titled Analysis summary and Top languages (top five, count and share of videos with voice and a language); auto-open checkbox | `apps/desktop-media/src/renderer/components/folder-ai-summary/DesktopFolderAiSummaryDashboard.tsx` |
| Summary shell | Same | Tabs, sticky header, geo download dialog | `apps/desktop-media/src/renderer/components/DesktopFolderAiSummaryView.tsx` |
| Subfolders → AI analysis pipelines | **Subfolders** tab | Rows: Total with sub-folders, This folder without sub-folders, one recursive row per immediate child | `apps/desktop-media/src/renderer/components/DesktopFolderAiSummaryTable.tsx` |
| Subfolders → Quick folder scan | Nested tab under Subfolders | New / Modified / Removed / Moved / Folders with media / Scan status | `apps/desktop-media/src/renderer/components/DesktopFolderQuickScanSummaryTable.tsx` |
| Face detection tab | **Face detection** | Media counts and face status split into Images and Videos; faces found/tagged, suggested matches, and people-per-image stay image-only | `apps/desktop-media/src/renderer/components/DesktopFolderFaceSummaryTable.tsx` |
| Speech to text tab | **Speech to text** | Videos, transcription percent without a count after it, search-index percent of videos with voice, transcribed count with without-voice, distinct languages and the leading names. Amber and red percents have no status icon. | `apps/desktop-media/src/renderer/components/DesktopFolderSpeechSummaryTable.tsx` |
| Geo-location tab | **Geo-location** | GPS Location extracted, Files with GPS, Location from file path by LLM | `apps/desktop-media/src/renderer/components/DesktopFolderGeoSummaryTable.tsx` |
| Insights library pick hub | Insights child rows when >1 root, or after Back from a single-root open | Title, root cards (short name + full path) | `apps/desktop-media/src/renderer/components/insights/desktop-insight-library-pick-hub.tsx` |
| Pipeline explainer | Info control on a card | Short slides (face, rotation, folder scan, geo) | `apps/desktop-media/src/renderer/components/folder-ai-summary/PipelineOnboardingModal.tsx` |
| Scan Play menu | Play on Folder tree scan | **Folder tree scan** → **Catch up** (disabled when nothing needs it) / **Re-read all files** | `apps/desktop-media/src/renderer/components/folder-ai-summary/FolderTreeScanPlayMenu.tsx` |
| Geo download confirm | First geo Play without a local database | ~2 GB GeoNames; OK / cancel | `DesktopFolderAiSummaryView.tsx` |

## States

| State | What the user sees |
|---|---|
| Card still loading | Spinner only — not `0`, `—`, or the word Pending |
| Details tab first open | Large spinner (`Loading summary…` as the accessible name); no placeholder table |
| Pipeline running for this folder | Play replaced by a spinner; title "… is running" |
| Pipeline queued for this folder | Hourglass; title "… is waiting in queue" |
| Scan card red | No file has been fully scanned yet, and a scan is still needed. The percent is 0%. |
| Scan card amber | Some files are scanned and some are not, including a high percent such as 98%. Also a finished scan older than the outdated-after setting (default 30 days). |
| Scan card green | Quick scan agrees the tree is current |
| No images | Image pipeline cards show **No images**. The Face detection card shows `—` on the Images column |
| Face kind missing or videos off | That Face detection column is `—`, with no face-count details. If video detection is off and the folder still has videos, the video dash says so on hover. The card border ignores that column |
| Images done, videos not started | Face card icon is not done. The Images line still shows analyzed (and face counts when detection has run). The Videos line shows how many are left |
| Load error | **Could not load folder summary.** |

## UX notes

- Folder tree scan opens in Summary. Expand on the title row shows the folder counts under the file counts for this visit only. **Details level** in the card settings menu saves Summary or Details for the next open. The settings icon stays in the narrow column with Play.
- Green check = complete, with no percent. Amber or red text is the percent alone, including **0%** when nothing has been analyzed. An empty card shows an em dash. Failed
  counts are a separate red/amber line, not a substitute for coverage. When every file was
  attempted and none succeeded, the pipeline is shown as not done (red), never green.
- **Images and videos** comes before **Images:**. Its card is **Face detection and recognition**.
  Images and Videos each have a status column and a detail column. The photo mark is above the image
  percent or check, and the video mark is above the video status. Detail columns are labeled
  Images and Videos and share a top row. The card color defaults to balanced: green or red only when
  both columns agree, otherwise amber. The title row has an expand control left of the settings icon.
  One click toggles Details and Summary. Details is the default and shows the With faces lines. Summary hides them.
  The settings menu offers Info and Card status color. The choices are saved with app settings and kept on the next launch.
  The Settings screen has no control for them.
  The Face detection tab uses the same image/video split for every row
  (with subfolders, without subfolders, and each child). Sub-folders stay collapsed until opened, and
  their counts are calculated only then. Face-detail columns stay image-only:
  `—` when the folder has no images, blank while images are not processed. The Subfolders face
  column stays one blended status.
- Dashboard Play is tree-wide. The media-header Analysis strip remains **direct images only**
  (`DesktopFolderAiPipelineStrip.tsx`) and is hidden while the summary is open.
- Child folder names in the Subfolders table open this same view for that child.
- **View wrongly rotated images** on the rotation card appears only when the wrongly-rotated
  count is greater than zero.
- Failed counts in table cells open the failed-files list (F-08-04), not a retry dialog.
- Closing the viewer is unrelated; this view is a main-pane mode, not an overlay. The progress
  dock stays available unless the photo viewer is open.
