# Folder scan & catalog — screens & UX

Section 6 of [F-02-01 Folder scan & catalog](README.md), expanded.

The scan has no workspace of its own. It is started from folder menus and observed in the
Background operations dock.

## Surfaces

| Screen / view | How the user gets there | Key elements | Component |
|---|---|---|---|
| Folder row menu | Right-click a folder row in the sidebar, or use its ⋮ button | **Dashboard**, **Scan for changes**, **AI analysis**, and **Find duplicates**. Scan and duplicates open a second page with **Back**. **AI analysis** opens a job list, and each job opens a third page with its run control and options. **Remove (does not delete)** is on library roots only. | `apps/desktop-media/src/renderer/components/SidebarTreeFolderMenu.tsx` |
| Folder tree scan card | Folder row menu → **Dashboard** → **Folder tree scan** | Freshness figures, a **Quick folder scan** table, and a play control opening the **Folder tree scan** menu | `apps/desktop-media/src/renderer/components/folder-ai-summary/DesktopFolderAiSummaryDashboard.tsx` |
| **Folder tree scan** menu | The play control on the folder scan card | Two items: **Catch up** and **Re-read all files** | `apps/desktop-media/src/renderer/components/folder-ai-summary/FolderTreeScanPlayMenu.tsx` |
| Scan progress card | Automatically, in the **Background operations** dock, whenever a scan runs | Phase title, step counter, progress bar, current folder, per-file list, **Cancel scan** | `apps/desktop-media/src/renderer/components/progress-dock/cards/MetadataScanCard.tsx` |
| Location database card | Enabling GPS detection, or a scan needing the database | Download or cache-load status, percentage, dataset progress label | `apps/desktop-media/src/renderer/components/progress-dock/cards/GeocoderInitCard.tsx` |
| Settings section | Settings → **Folder scanning, file metadata and Geo-location** | All of this module's controls | `apps/desktop-media/src/renderer/components/DesktopSettingsSection.tsx` |

## Progress card titles by phase

The card retitles itself as the scan moves through its steps. The step count is fixed before
the first step: three, plus one when GPS place names are on, plus one when any file is over
64 MiB, plus one when this job will fingerprint a file over 128 MiB. A folder of only large
files starts on that large-file step. All copy is defined in
`apps/desktop-media/src/renderer/lib/ui-text.ts`.

| Phase | Card title | Step label |
|---|---|---|
| Preparing | Media metadata scan - Indexing file identity | Checking files on disk |
| Scanning | Media metadata scan - updating database | Reading metadata and updating database |
| Large files (only when a file is over 64 MiB) | Media metadata scan - large files | Large files |
| Geocoding (only when GPS detection is on) | Media metadata scan - updating locations | Updating location data from GPS |
| Fingerprinting large files (only when this job will fingerprint a file over 128 MiB) | Media metadata scan - fingerprinting large files | Fingerprinting large files |
| Finalizing | Media metadata scan - finalizing results | Finalizing scan results |
| Idle or complete | Media metadata scan | Metadata scan idle. / Metadata scan completed. |

## States

| State | What the user sees |
|---|---|
| Idle | No scan card in the dock |
| Preparing | Step 1, counting files as their identity is recorded |
| Scanning | Step 2, with the folder currently being read named, and files appearing in the list as they are created, updated or fail |
| Geocoding | Step 3 of 4, counting geocoded items and reporting how many gained location data |
| Finalizing | The last step, a short fixed-length pass with no per-file detail |
| Completed with changes | A summary of created, updated, unchanged, failed and cancelled counts, plus geocoding results when applicable; the card stays until dismissed |
| Completed with no changes | The card removes itself as soon as the scan finishes |
| Cancelled | The remaining files are shown as cancelled and the summary reports them |
| Failed files present | The failing files are named with their error, and remain listed after completion |

## UX notes

- Thumbnails never wait for a scan. A folder is browsable within seconds of selection, and the
  scan enriches what is already on screen.
- Only files that were actually created, updated or failed are pushed to the card's list.
  Unchanged files are counted but not enumerated, which keeps a large no-op scan quiet.
- Per-file updates are batched before reaching the UI, so a fast scan does not flood the dock.
- **Include sub-folders** is a per-folder, per-action choice made in the menu, not a setting. Each
  pipeline row in the folder menu carries its own copy of the checkbox.
- The **Folder tree scan** menu is always available. **Catch up** reads new, edited, and renamed
  files, plus every file in a folder that has never had a full scan. It is disabled when there is
  nothing of that kind. **Re-read all files** visits every file in the tree. Neither is destructive.
- While a catch-up includes folders that have never had a full scan, the dock card is titled
  **Media metadata scan — catch up** and counts **folders scanned** as each of those folders finishes.
  **Re-read all files** titles the card **Media metadata scan — all files**.
- The scan card is hidden while the full-screen viewer is open, along with the rest of the dock.
  The scan keeps running.
- After a scan with catalog changes completes, the currently displayed items refresh their
  metadata in place and the folder status indicators are re-read, so the grid and sidebar reflect
  the new state without the user re-selecting the folder.
- On a large tree the first phase can take a long time with little visible movement, because
  progress is reported per file while the work is organised per folder. This is a known
  limitation, analysed in `docs/ARCHITECTURE/MEDIA-METADATA-SCAN-PROGRESS-DELAY.md`.
