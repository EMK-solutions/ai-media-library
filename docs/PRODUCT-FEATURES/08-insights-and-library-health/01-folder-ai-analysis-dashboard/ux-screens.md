# Folder AI analysis dashboard — screens & UX

Screens for [F-08-01](README.md).

## Screens

| Screen / view | How the user gets there | Key elements | Component |
|---|---|---|---|
| Summary dashboard | Folder ⋮ **AI analysis dashboard**; Insights hub; empty-folder auto-open; Analysis strip **Analysis** | In the top bar: title with the path in its tooltip, **Updated … ago** when the summary is stored, Refresh, X; Images/Videos; File scan and metadata; Images and videos: Face detection and recognition; Images: pipeline cards; Videos: speech to text, without voice, language count, and in details two equal columns titled Analysis summary and Top languages (top five, count and share of videos with voice and a language); auto-open checkbox | `apps/desktop-media/src/renderer/components/folder-ai-summary/DesktopFolderAiSummaryDashboard.tsx` |
| Summary shell | Same | Sticky row of tabs, geo download dialog | `apps/desktop-media/src/renderer/components/DesktopFolderAiSummaryView.tsx` |
| Subfolders → AI analysis pipelines | **Subfolders** tab | Rows: Total with sub-folders, This folder without sub-folders, one recursive row per immediate child | `apps/desktop-media/src/renderer/components/DesktopFolderAiSummaryTable.tsx` |
| Subfolders → Quick folder scan | Nested tab under Subfolders | New / Modified / Removed / Moved / Folders with media / Scan status | `apps/desktop-media/src/renderer/components/DesktopFolderQuickScanSummaryTable.tsx` |
| Face detection tab | **Face detection** | Media counts and face status split into Images and Videos; faces found/tagged, suggested matches, and people-per-image stay image-only | `apps/desktop-media/src/renderer/components/DesktopFolderFaceSummaryTable.tsx` |
| Speech to text tab | **Speech to text** | Videos, transcription percent without a count after it, search-index percent of videos with voice, transcribed count with without-voice, distinct languages and the leading names. Only **Done** has a status icon. | `apps/desktop-media/src/renderer/components/DesktopFolderSpeechSummaryTable.tsx` |
| Geo-location tab | **Geo-location** | GPS Location extracted, Files with GPS, Location from file path by LLM | `apps/desktop-media/src/renderer/components/DesktopFolderGeoSummaryTable.tsx` |
| Insights library pick hub | Insights child rows when >1 root, or after Back from a single-root open | Root cards (short name, with the parent folder when two names are equal, and full path) | `apps/desktop-media/src/renderer/components/insights/desktop-insight-library-pick-hub.tsx` |
| Pipeline explainer | Info control on a card | Short slides (face, rotation, folder scan, geo) | `apps/desktop-media/src/renderer/components/folder-ai-summary/PipelineOnboardingModal.tsx` |
| Scan Play menu | Play on Folder tree scan | **Folder tree scan** → **Catch up** (disabled when nothing needs it) / **Re-read all files** | `apps/desktop-media/src/renderer/components/folder-ai-summary/FolderTreeScanPlayMenu.tsx` |
| Geo download confirm | First geo Play without a local database | ~2 GB GeoNames; OK / cancel | `DesktopFolderAiSummaryView.tsx` |

## States

| State | What the user sees |
|---|---|
| Card still loading | Spinner only — not `0`, `—`, or the word Pending |
| Details tab first open | Large spinner (`Loading summary…` as the accessible name); no placeholder table |
| Pipeline running for this folder | The button says **Running** with a spinner; title "… is running" |
| Pipeline queued for this folder | The button says **Queued** with an hourglass; title "… is waiting in queue" |
| Scan card gray, **Not started** | No file has been fully scanned yet, and a scan is still needed |
| Scan card blue, a percent | Some files are scanned and some are not, including a high percent such as 98% |
| Scan card amber, **Needs attention** | Files were added or changed, or a finished scan is older than the outdated-after setting (default 30 days) |
| Scan card green, **Done** | Quick scan agrees the tree is current |
| No images | Image pipeline cards show **No images**. The Face detection card shows `—` on the Images column |
| Face kind missing or videos off | That Face detection column is `—`, with no face-count details. If video detection is off and the folder still has videos, the video dash says so on hover. The card status ignores that column |
| Images done, videos not started | The face card is in progress. The Images line still shows analyzed (and face counts when detection has run). The Videos line shows how many are left |
| Load error | **Could not load folder summary.** |

## UX notes

- Folder tree scan opens in Summary. Expand on the title row shows the folder counts under the file counts for this visit only. **Details level** in the card settings menu saves Summary or Details for the next open. The settings icon sits beside the **Run** button.
- Status words have one color each on cards and in tables: **Not started** gray, a percent blue,
  **Needs attention** amber, **All failed** red, **Done** green with a check. An empty card shows an
  em dash. A finished job with some failed files stays green, with a small red count such as
  **3 failed** beside it. Only when every file failed is the job **All failed**, never green.
- **Images and videos** comes before **Images:**. Its card is **Face detection and recognition**.
  Images and Videos are two equal columns with their own status word, progress bar and lines. The
  status word of the card combines both ([BR-15](business-rules.md)). The title row has an expand control.
  One click toggles Details and Summary. Details is the default and shows the With faces lines. Summary hides them.
  The settings menu offers Info and Card status color. The choices are saved with app settings and kept on the next launch.
  The Settings screen has no control for them.
  The Face detection tab uses the same image/video split for every row
  (with subfolders, without subfolders, and each child). Sub-folders stay collapsed until opened, and
  their counts are calculated only then. Face-detail columns stay image-only:
  `—` when the folder has no images, blank while images are not processed. The Subfolders face
  column stays one blended status.
- Title, Refresh, X and the tabs stay in view while a table scrolls down or sideways. A long title is
  cut off, and its tooltip shows the full path.
- Dashboard **Run** is tree-wide. The Analysis strip above the photos is for **direct files only**
  (`DesktopFolderAiPipelineStrip.tsx`) and is hidden while the summary is open.
- Child folder names in the Subfolders table open this same view for that child.
- **View wrongly rotated images** on the rotation card appears only when the wrongly-rotated
  count is greater than zero.
- Failed counts in table cells (**3 failed**) open the failed-files list (F-08-04), not a retry dialog.
- Closing the viewer is unrelated; this view is a main-pane mode, not an overlay. The progress
  dock stays available unless the photo viewer is open.
