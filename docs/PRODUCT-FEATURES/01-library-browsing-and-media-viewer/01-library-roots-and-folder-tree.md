---
id: F-01-01
module: 01-library-browsing-and-media-viewer
title: Library roots & folder tree
status: shipped
last_reviewed: 2026-12-26
source_of_truth:
  - apps/desktop-media/src/renderer/hooks/use-folder-tree-handlers.ts
  - apps/desktop-media/src/renderer/components/SidebarTree.tsx
  - apps/desktop-media/src/renderer/components/app-frame/FoldersPanelContent.tsx
  - apps/desktop-media/src/renderer/lib/app-panel-profile.ts
  - apps/desktop-media/src/renderer/lib/library-root-labels.ts
  - apps/desktop-media/src/renderer/components/RemoveFolderDialog.tsx
  - apps/desktop-media/electron/ipc/fs-handlers.ts
  - apps/desktop-media/src/renderer/stores/desktop-slice.ts
related:
  - F-01-02
  - F-01-07
---

# Library roots & folder tree

> Point the app at folders you already have on disk, then navigate them in the sidebar exactly
> as they are, without importing, copying or moving a single file.

## 1. Summary

The user adds one or more folders from their disk as **library roots**. Each root becomes the
top of a tree below **Folders** in the navigation panel that mirrors the real directory structure, and any
folder in that tree can be selected to show its photos and videos in the main pane. Nothing is
copied into an app-managed location: the app reads files where they live, so the same folders
keep working in the file manager and in other tools.

The tree is also where the user learns how far the app has got with a folder. Every row carries
a small status indicator summarising whether the AI jobs the user cares about have finished for the
files underneath it, and a per-folder menu is the entry point for scanning and for the AI pipelines
themselves — those actions belong to other modules and are only launched from here.

Removing a library root takes the folder out of the tree and never touches the files. What the app
knows about them stays in its database, unless the user chooses to delete that too.

Adding the first folder is step 1 of the recommended setup path in
[`../JOURNEYS.md`](../JOURNEYS.md); everything else in the product depends on it.

## 2. User stories

- **As a photo owner** I want to add an existing folder and see it appear in the app, **so that**
  I do not have to reorganise my disk before I can use the product.
- **As a browsing user** I want to walk the same folder hierarchy I already know, **so that** I
  never have to guess where the app put my photos.
- **As someone processing a large archive** I want to see at a glance which folders are already
  done, **so that** I can decide what to queue next.
- **As a cautious user** I want removing a folder from the app to be obviously harmless,
  **so that** I can experiment without risking my originals.
- **As a user who no longer wants a folder in this library** I want the app to forget what it knows
  about its files, **so that** they no longer show up in albums, people and search.

This is not a file manager: the tree cannot create, rename, move or delete folders on disk.

## 3. Scope

**In scope**

- Adding and removing library roots
- Expanding, collapsing and selecting folders in the sidebar tree
- Loading a folder's subfolders on demand, and reconciling folders that no longer exist
- The per-folder status indicator and its tooltip
- What happens to the app's state when a root or subtree disappears
- Deleting the app's records of a removed folder

**Out of scope**

- The photos and videos themselves — see [Folder media browsing](02-folder-media-browsing.md)
- Running scans and AI pipelines from the folder menu — owned by
  [M-02](../02-catalog-and-metadata/README.md), [M-03](../03-ai-image-analysis/README.md),
  [M-04](../04-people-and-faces/README.md) and [M-05](../05-search-and-discovery/README.md)
- The folder analysis dashboard reached from the folder menu — owned by
  [M-08](../08-insights-and-library-health/README.md)
- Creating or editing folders on disk

**Handled elsewhere**

| Concern | Owned by |
|---|---|
| Cataloguing the files inside a folder | [M-02 Catalog & Metadata](../02-catalog-and-metadata/README.md) |
| What the status colours are computed from | [M-09 Background Processing](../09-background-processing/README.md) |
| Duplicate-file checks launched from the folder menu | [M-08 Insights & Library Health](../08-insights-and-library-health/README.md) |
| Settings screens for the options below | [Settings screen](../11-settings-and-configuration/01-settings-screen.md) |

## 4. Sub-features

| ID | Sub-feature | What the user gets | Status |
|---|---|---|---|
| F-01-01.1 | Add a library root | A native folder picker; the chosen folder becomes a new tree in the sidebar | shipped |
| F-01-01.2 | Expand and collapse folders | Subfolders are read from disk when a folder is opened, and again when an already open folder is selected | shipped |
| F-01-01.3 | Select a folder | The main pane switches to that folder's media; any active search results are cleared | shipped |
| F-01-01.4 | Folder status indicator | A per-row mark or spinner summarising AI progress for everything under that folder, with an explanatory tooltip | shipped |
| F-01-01.5 | Folder row menu | Right-click or the row's menu button opens the folder's scan, AI, summary and duplicate actions | shipped |
| F-01-01.6 | Remove a library root | The root disappears from the tree; files on disk are untouched and the app keeps its records | shipped |
| F-01-01.7 | Reconcile vanished folders | Subfolders deleted outside the app are dropped from the tree and from stored folder status when the parent is expanded, or when an already expanded parent is selected | shipped |
| F-01-01.8 | Delete the records of a removed root | A checkbox in the remove dialog, off each time, that also deletes what the app knows about the files | shipped |

## 5. User journeys

### J-01-01-1 — Add the first library folder

**Trigger:** the user opens the app for the first time and has no folders yet.
**Preconditions:** the user has photos in a folder on a local disk.

1. Below **Folders**, the panel shows a single **Add library folder** button in place of a tree.
2. The user clicks it and picks a folder in the operating system's directory picker
   ("Select media library folder").
3. The folder appears as a new root row, labelled with its name. The tooltip shows the full path.
4. Because **After adding a media library root folder, start a full metadata scan** is on by default, a
   recursive folder scan starts immediately in the background and reports progress in the
   progress dock.
5. The user clicks the root row to select it and see its media.

**Outcome:** the library root is registered, survives restarts, and its files are being
catalogued.

**Alternate paths**

- The picker is cancelled → nothing is added and no scan starts.
- At least one root already exists → the add control is a **+** button in the **Folders** row instead of
  the full-width button. It shows when the mouse or the keyboard focus is on that row.
- The same folder is picked twice → it is not added a second time.
- The setting for scanning on add has been turned off → the root is added only, and the user
  runs **Scan for file changes** from the folder menu when ready.
- The folder belongs to another [library](../11-settings-and-configuration/05-libraries.md) → it is
  not added and not scanned; see BR-12.

**Recommendation reflected in the product:** start with one modest folder rather than an entire
archive, as described in step 1 of [`../JOURNEYS.md`](../JOURNEYS.md).

### J-01-01-2 — Navigate to a folder inside a root

**Trigger:** the user wants the photos in a subfolder several levels down.

1. The user clicks the chevron on the root row; the app reads that folder's subfolders and lists
   them indented beneath it.
2. Rows for folders that themselves contain subfolders keep a chevron; rows without get a blank
   space in its place.
3. The user clicks a folder's label. The folder expands if it was collapsed **and** becomes the
   selected folder, so a single click both drills in and shows the media.
4. Repeating this walks down the tree; clicking an expanded row's chevron collapses it again.

**Outcome:** the target folder is selected and its media is streaming into the main pane.

**Alternate paths**

- The clicked folder has no direct photos or videos but does have subfolders → it is expanded
  automatically and, with the default setting, the folder AI summary opens instead of an empty
  grid (see [Folder media browsing](02-folder-media-browsing.md)).
- A subfolder was deleted outside the app since it was last listed → it disappears from the tree
  on this expand, along with anything the app had cached about it.
- A direct child was renamed outside the app while its parent stayed expanded → selecting that
  parent row shows the new name and drops the old one.

**Failure paths**

- The folder cannot be read (permissions, disconnected drive) → no children appear; the row
  stays in the tree and can be retried.

### J-01-01-3 — Read a folder's processing state from the tree

**Trigger:** the user wants to know what still needs running before browsing or searching.

1. Each row shows a small icon left of its name.
2. Hovering it shows the state of the whole subtree and the jobs with open or failed files, for
   example "In progress" and below it "Image analysis: 40 of 148".
3. The user opens the folder menu on a row that is not complete and starts the pipeline from
   **AI analysis**, or opens **Dashboard** for the detailed breakdown.

**Outcome:** the user can target work at the folders that need it instead of re-running
everything.

**Alternate paths**

- A job is currently running for that folder → the icon becomes a spinner and the tooltip starts with
  "Running".
- The status has not been loaded yet → a neutral spinner is shown with "Loading status".
- The status could not be read → no mark, and the tooltip says "Status not available". The next successful read brings the mark back.

### J-01-01-4 — Remove a library root

**Trigger:** the user no longer wants a folder in the app.

1. The user right-clicks the root row, or clicks its menu button.
2. At the bottom of the menu, below a separator, the only root-specific entry reads
   **Remove from library**.
3. If the app has records of files in the folder, a dialog says **The files stay on your disk.** Its
   checkbox **Also delete what the app knows about its {count} files** is off.
4. The user confirms with **Remove**. The row disappears together with its open subfolders.
5. If the selected folder was inside the removed root, the main pane returns to
   "Select a folder to view media".

**Outcome:** the folder is out of the tree and every file remains exactly where it was on disk. The
app keeps its records, so albums, people and AI search can still show these files.

**Alternate paths**

- The user turns the checkbox on → the dialog warns **AI results, face names, ratings and album
  entries are lost. This cannot be undone.** and the button is a red **Remove and delete**. A
  progress bar shows how many files are done. The row disappears at the end. See
  [What is deleted](#what-is-deleted).
- Work is running and the checkbox is on → the dialog lists the work. **Stop work and delete** stops
  it and deletes.
- The app has no records of files in the folder, or cannot tell → the row disappears at once,
  without a dialog.
- The user adds the folder again after deleting → its files are new to the app. A scan reads them,
  and AI analysis has to run again. Only what is stored in the files comes back.
- The row is a subfolder rather than a root → the remove entry is not offered; only roots can be
  removed.

**Failure paths**

- The records cannot be deleted, for example because the running work does not stop → the dialog
  says why and the folder stays in the tree. When some records are already gone, it says so and
  shows the new number of files. Removing again finishes the work.
- The app closes during the deletion → the folder is still in the tree. If records are left, removing
  it again with the checkbox on deletes the rest. If none are left, the work was finished, and the
  row disappears at once.
- The user picks a folder to add while records are being deleted → it is not added, and a dialog says
  to add it afterwards.

## 6. Screens & UX

| Screen / view | How the user gets there | Key elements | Component |
|---|---|---|---|
| Navigation panel | Always at the left, unless it is hidden | The groups **Library** (Folders, Albums, People), **Documents** and **Insights**. **Settings** and the [library button](../11-settings-and-configuration/05-libraries.md) stay at the bottom | `apps/desktop-media/src/renderer/components/app-frame/DesktopAppFrame.tsx` |
| Folders | First entry of the **Library** group. Its page is open on launch | The tree below the entry, an arrow that folds only the tree, and **+** (**Add library folder**) on hover or keyboard focus when roots exist | `apps/desktop-media/src/renderer/components/app-frame/FoldersPanelContent.tsx` |
| Folder tree | Below the **Folders** entry | One row per folder: chevron, status icon, label, menu button on hover or keyboard focus | `apps/desktop-media/src/renderer/components/SidebarTree.tsx` |
| Folder row menu | Right-click a row, or click its menu button | **Dashboard**, **Scan for changes**, **AI analysis**, and **Find duplicates**. Scan and duplicates open a second page with **Back**. **AI analysis** opens a job list, and each job opens a third page. **Remove from library** is on roots only. | `apps/desktop-media/src/renderer/components/SidebarTreeFolderMenu.tsx` |
| Remove dialog | **Remove from library**, when the app has records of files in the folder | The folder path, one checkbox, **Cancel** and **Remove** | `apps/desktop-media/src/renderer/components/RemoveFolderDialog.tsx` |
| Empty panel | No library roots added yet | Single outlined **Add library folder** button | `apps/desktop-media/src/renderer/components/DesktopFoldersSidebarPanel.tsx` |

**States**

| State | What the user sees |
|---|---|
| No roots | The **Add library folder** button and no tree |
| Root added, not expanded | One row with the name of the folder. The tooltip shows the full path |
| Loading children | The row stays in place; children appear when the folder has been read |
| Status unknown | A neutral grey spinner as the row's status icon |
| Status could not be read | No mark; the tooltip says "Status not available" |
| Job running for the folder | A blue spinner as the row's status icon |
| No scanned files for the selected jobs | A thin gray square |
| No selected job started | A gray square |
| Work left in a selected job | A blue square with a line |
| Every selected job done, also when some files failed | A green square with a check. The dashboard lists the failed files |
| Every selected job tried and no file succeeded | A red crossed square |
| No job selected in Settings | No mark. The folder name stays in its place |
| Remove dialog, checkbox on | A warning and the red button **Remove and delete** |
| Remove dialog, work is running | **This work is running and will be stopped:** with up to five kinds of work and a count of the rest. The button is **Stop work and delete** |
| Remove dialog, deleting | **Stopping running work…**, then **Deleting {done} of {total}** with a progress bar. Both buttons are disabled |
| Remove dialog, deletion failed | The reason in red, and the number of files that are left. The folder stays |
| Panel in **Icons only** | The tree is hidden. **Folders** widens the panel, and choosing a folder narrows it again |
| Narrow window, for example at high zoom | The panel opens over the page with a button at the top, and closes after choosing a folder |

**UX notes**

- Every row shows the folder name. For a root row the **full path** is the tooltip and the name for screen
  readers. Two roots with the same name also show their parent folder, for example `Photos (Archive)`, and
  their full path when the parents are the same too. A drive and a network share always show their path.
- The row's menu button is revealed on hover or keyboard focus and pinned open while its menu is open, so the
  pointer can travel to the menu without losing it.
- The menu is positioned at the pointer (or under the button) and clamped into the window, so it
  is never cut off by the sidebar's scroll area.
- The chevron reads "Expand folder" / "Collapse folder". The name of the row holds no status,
  and the status text is its description for assistive technology.
- Each status has its own shape, so that it can be read without color.

## 7. Business rules

| ID | Rule | Why it exists | Defined in |
|---|---|---|---|
| BR-1 | Adding a library root starts a recursive full folder scan of that root when **After adding a media library root folder, start a full metadata scan** is on (the default). | The rest of the product needs the catalog; doing it on add removes a step the user would otherwise forget. | `apps/desktop-media/src/renderer/actions/library-folder-actions.ts` |
| BR-2 | The same folder cannot be added twice as a root. | Duplicate trees would double every count and status. | `apps/desktop-media/src/renderer/stores/desktop-slice.ts` |
| BR-3 | Clicking a folder's label expands it when it is collapsed and expandable, and always selects it; clicking the chevron only expands or collapses. | One click should both drill in and show photos, while still allowing pure navigation. | `apps/desktop-media/src/renderer/components/SidebarTree.tsx` |
| BR-4 | A folder's direct subfolders are read from disk when it is first expanded, and again when its row is selected while it is already expanded. A renamed or removed direct child replaces the cached name. | The open tree has to match the disk after a rename, without re-reading every folder on every click. | `apps/desktop-media/src/renderer/hooks/use-folder-tree-handlers.ts`, `apps/desktop-media/src/renderer/lib/apply-direct-folder-children.ts` |
| BR-5 | When an expand reveals that previously listed subfolders are gone, those subtrees are dropped from the tree, from cached child lists and from stored folder status; if the selected folder was inside one, the selection and the media pane are cleared. | The tree must not show folders that no longer exist, and stale status would misreport coverage. | `apps/desktop-media/src/renderer/hooks/use-folder-tree-handlers.ts`, `apps/desktop-media/electron/ipc/fs-handlers.ts` |
| BR-6 | Removing a library root never writes, moves or deletes a file or folder on disk, with or without the checkbox. | Trust: the app is read-only towards the user's originals unless write-back is explicitly enabled. | `apps/desktop-media/src/renderer/lib/remove-library-root.ts`, `apps/desktop-media/electron/folder-records/forget-folder.ts` |
| BR-7 | **Remove from library** appears only on library root rows. | Subfolders are part of a root and cannot be detached individually. | `apps/desktop-media/src/renderer/components/sidebar-tree-folder-menu-pages.tsx` |
| BR-8 | Selecting a folder clears the current media list and any active AI search results before loading the new folder. | Prevents a mixture of search results and folder contents in one grid. | `apps/desktop-media/src/renderer/hooks/use-folder-tree-handlers.ts` |
| BR-9 | The status icon is a spinner while a job runs for that folder, a neutral spinner while its counts load, nothing when they could not be read, and otherwise a mark for the selected jobs of the subtree: done, in progress, not started, all failed, or no scanned files. | One glance per row has to answer "is this folder done?" without opening anything. | `apps/desktop-media/src/renderer/components/FolderStatusMark.tsx`, `apps/desktop-media/src/shared/folder-status.ts` |
| BR-10 | Only the jobs chosen in **Counts toward folder status** decide the mark. Rules: [Failed files & folder status](../08-insights-and-library-health/04-failed-files-and-folder-status.md). | Users who deliberately skip a slow job should not see their whole library flagged as incomplete. | `apps/desktop-media/src/shared/folder-status.ts` |
| BR-11 | Expanding a folder refreshes the job counts for the newly visible rows. | Otherwise newly revealed rows would sit on a loading spinner indefinitely. | `apps/desktop-media/src/renderer/hooks/use-folder-tree-handlers.ts` |
| BR-12 | A folder that is the same as, inside of or above a folder of another library is not added. The dialog **This folder cannot be added** names that library and offers **Choose another folder**. Removed libraries are ignored. | A folder belongs to one library. | `apps/desktop-media/src/renderer/actions/library-folder-actions.ts`, `apps/desktop-media/electron/library-profiles/root-overlap.ts` |
| BR-13 | The records of a removed folder are deleted only when the checkbox is on. It is off each time the dialog opens. | Weeks of AI results must not go by accident. | `apps/desktop-media/src/renderer/actions/remove-folder-actions.ts` |
| BR-14 | Files that another folder of the library also covers keep their records, also when the two folders lead to the same files through a link, a mapped drive or another name of the same network folder. The number in the dialog leaves them out. When the drive of a folder does not answer within a few seconds, only the folder paths are compared. Section 13 names the cases that are not recognized. | They are still in the library. A drive that is off must not block the removal of another folder. | `apps/desktop-media/electron/lib/folder-scope.ts`, `apps/desktop-media/electron/lib/folder-identity.ts`, `apps/desktop-media/electron/folder-records/read-folder-scope.ts` |
| BR-15 | Listed work must be confirmed before it is stopped. All jobs of the library stop, not only those of this folder. Automatic folder scans stop without being listed, and a TV broadcast goes on. | A running job could write the records again. | `apps/desktop-media/electron/folder-records/forget-folder.ts` |
| BR-16 | With the checkbox on, the folder leaves the tree only after its records were deleted. When that fails, it stays. | The user can repeat it. | `apps/desktop-media/src/renderer/actions/remove-folder-actions.ts` |
| BR-17 | People keep their names and albums stay, also when they are empty. | The user made them. | `apps/desktop-media/electron/db/media-item-cascade.ts` |
| BR-18 | When the folder list of the library was damaged or cannot be read, nothing is deleted. | The app cannot tell which files other folders cover. | `apps/desktop-media/electron/ipc/folder-records-handlers.ts` |
| BR-19 | No folder is added while records are being deleted. | The deletion would not know that this folder's files must keep their records. | `apps/desktop-media/src/renderer/actions/library-folder-actions.ts` |

## 8. Settings & defaults

| Setting (UI label) | Default | Effect | Advanced? |
|---|---|---|---|
| After adding a media library root folder, start a full metadata scan | On | Starts a recursive full folder scan immediately after a root is added | No |
| Counts toward folder status | AI search index, Face detection, Image analysis | The jobs that decide the status icon | No |

Defined in `apps/desktop-media/src/shared/ipc.ts`
(`DEFAULT_FOLDER_SCANNING_SETTINGS`).

## 9. Data & persistence

| Data | Where | User-visible meaning |
|---|---|---|
| Library roots | Settings file of the open library ([F-11-05](../11-settings-and-configuration/05-libraries.md)) | The added folders come back after a restart; each library has its own |
| Folder AI status and job counts | Local catalog database | Row indicators reflect real processing history, not just this session |
| Expanded folders, selected folder, cached child lists | Session state only | The tree opens collapsed after a restart, with no folder selected |

Removing a library root forgets which of its subfolders were open. The files are not touched, and the
records of the files stay in the catalog database.

### What is deleted

With the checkbox on, the app also deletes what it knows about the files in the folder:

| Deleted | Kept |
|---|---|
| Catalog entries with dates, places and ratings | The files on disk |
| AI descriptions, search index and speech text | Records of files that another folder of the library covers |
| Faces, and which person they belong to | People and people groups |
| Album entries | Albums |
| Scan and AI status of the folders | Settings and AI models |

- **There is no undo.** Only a [backup of the database](../11-settings-and-configuration/04-app-data-locations.md)
  brings the records back.
- **Time:** about 15 seconds for 10,000 files and a minute for 40,000, measured on one computer.
  A hard disk takes longer.
- **The database file does not get smaller.** The app uses the free space for new records.

## 10. Dependencies & failure modes

| Depends on | Needed for | What the user sees if unavailable |
|---|---|---|
| The folders being readable at their recorded paths | Listing children and streaming media | The row remains but shows no children; selecting it yields an empty pane |
| Local catalog database | Folder status indicators | Rows without counts show no mark, with the tooltip "Status not available" |
| [M-02 Catalog & Metadata](../02-catalog-and-metadata/README.md) | The scan triggered on add, and the data behind status | Status never progresses past "not done" |

## 11. Automatable actions & API surface

| Action / channel | Parameters | Intent |
|---|---|---|
| `selectLibraryFolder` (`media:select-library-folder`) | — | Ask the user for a folder and return its path |
| `readFolderChildren` (`media:read-folder-children`) | `folderPath` | List a folder's subfolders, each flagged with whether it has subfolders of its own |
| `pruneFolderAnalysisForMissingChildren` (`media:prune-folder-analysis-for-missing-children`) | `parentPath`, `existingChildren` | Drop stored folder status for children that no longer exist |
| `addLibraryRoot` / `removeLibraryRoot` | `path` | Register or forget a library root |
| `createRemoveFolderActions` | store, API | Open the remove dialog, set the checkbox, cancel and confirm |
| `folderRecords.count` (`folder-records:count`) | `folderPath`, `keptFolders` | Count the files whose records would be deleted |
| `folderRecords.forget` (`folder-records:forget`) | `folderPath`, `keptFolders`, `stopRunningWork` | Delete the records. Refuses while work runs, unless `stopRunningWork` is `true` |
| `folderRecords.onProgress` (`folder-records:progress`) | — | Deleted and total number of files |
| `toggleFolderExpand` | `folderPath` | Open or close a row |
| `handleSelectFolder` | `folderPath`, `{ suppressAutoMetadataScan }` | Select a folder and start streaming its media |
| `getFolderAnalysisStatuses` (`media:get-folder-analysis-statuses`) | — | Read the per-folder processing status |
| `getFolderStatusProgress` (`media:get-folder-status-progress`) | `folderPaths`, `jobs` | Read the counts per job used by the indicators |

Channel names are defined in `apps/desktop-media/src/shared/ipc.ts` and
`apps/desktop-media/src/shared/folder-records-ipc.ts`; handlers in
`apps/desktop-media/electron/ipc/fs-handlers.ts` and
`apps/desktop-media/electron/ipc/folder-records-handlers.ts`; renderer actions in
`apps/desktop-media/src/renderer/hooks/use-folder-tree-handlers.ts`.

## 12. Quality & test coverage

| Type | Test | Covers |
|---|---|---|
| E2E | `apps/desktop-media/tests/e2e/folder-browsing.spec.ts` | Adding a folder shows it in the tree; clicking it updates the header; removing it keeps records and files; removing it with the checkbox, by keyboard, deletes only its records, and adding it again scans it as new; Cancel changes nothing; selecting an already expanded folder replaces a child renamed on disk |
| E2E | `apps/desktop-media/tests/e2e/app-launch.spec.ts` | The panel shows all its entries, and the page the folder-selection empty state, on first launch |
| E2E | `apps/desktop-media/tests/e2e/sidebar-navigation.spec.ts` | Switching away from and back to Folders, and changing the layout of the panel |
| E2E | `apps/desktop-media/tests/e2e/navigation-panel.spec.ts` | Icons only, a hidden and a floating panel are kept after a new start; the tree in icons only; the folder menu in a floating panel |
| Component | `apps/desktop-media/src/renderer/components/app-frame/FoldersPanelContent.test.tsx`, `apps/desktop-media/src/renderer/components/app-frame/DesktopAppFrame.test.tsx` | **Add library folder** with and without roots, and the panel around the tree |
| Unit | `apps/desktop-media/src/renderer/lib/library-root-labels.test.ts` | Short names of the roots, also when two are equal |
| Unit | `apps/desktop-media/src/renderer/lib/is-path-within-parent.test.ts` | The path containment used to decide which subtrees are affected by a removal |
| Unit | `apps/desktop-media/electron/lib/folder-scope.test.ts` | Which paths belong to a removed folder: similar names, letter case, server paths, folders that stay |
| Unit, integration | `apps/desktop-media/electron/folder-records/read-folder-scope.test.ts`, `apps/desktop-media/electron/folder-records/forget-folder-links.integration.test.ts` | Folders that lead to the same files through a link or two network names, with a real scan; a drive that is off |
| Integration | `apps/desktop-media/electron/db/forget-folder-records.integration.test.ts`, `apps/desktop-media/electron/db/forget-folder-records-crash.integration.test.ts`, `apps/desktop-media/electron/db/media-item-cascade.integration.test.ts` | What is deleted and what stays, for every table; a crash after any step; files are not touched |
| Unit | `apps/desktop-media/electron/folder-records/forget-folder.test.ts` | Every reason to refuse; the order of stopping work and deleting |
| Unit | `apps/desktop-media/src/renderer/actions/remove-folder-actions.test.ts` | The checkbox starts off; the folder stays when deleting fails |
| Component | `apps/desktop-media/src/renderer/components/RemoveFolderDialog.test.tsx` | Texts, buttons and progress of the dialog |
| Unit | `apps/desktop-media/src/shared/folder-status.test.ts`, `apps/desktop-media/src/renderer/lib/folder-status-text.test.ts` | Status and tooltip of a folder from the counts |
| Component | `apps/desktop-media/src/renderer/components/SidebarTree.menu.test.tsx` | Status icon, name and description of a row, and the row menu |
| E2E | `apps/desktop-media/tests/e2e/folder-status-checklist.spec.ts` | Status icon and its description for different jobs |
| Unit | `apps/desktop-media/src/renderer/lib/main-app-sidebar-active-section-id.test.ts` | Which sidebar section is treated as active |
| Component | `packages/media-viewer/src/main-app-sidebar.test.tsx` | Sidebar section shell: expansion, labels and header controls |

**Coverage gaps:** there is no automated test for the vanished-subfolder reconciliation on
expand, or for the scan that is triggered when a root is added.

## 13. Known limitations & open questions

- **Limitation:** the tree cannot be searched or filtered; reaching a deep folder in a large
  archive means expanding each level.
- **Limitation:** a folder that stays collapsed is not watched. Direct children of an open folder
  are refreshed when that folder's row is selected. New folders deeper in a collapsed branch
  appear only after that branch is opened.
- **Limitation:** the app never watches the file system, so new folders appear only after a
  manual expand.
- **Limitation:** deleting the records of a folder cannot be undone, and it cannot be cancelled once
  it runs.
- **Limitation:** the records can only be deleted while the folder is removed. For a folder that was
  removed before, add it again and remove it with the checkbox on.
- **Limitation:** when two folders of the library lead to the same files through a link, a mapped
  drive or two names of a network folder, and that drive is off while one of them is removed with the
  checkbox on, the records of the shared files can be deleted.
- **Limitation:** the same can happen when the two folders come from two different network shares, and
  one share lies inside the other.
- **Limitation:** when one file is in two library folders through a hard link, removing one of the
  folders with the checkbox on can delete the records of that file.
- **Limitation:** the database file keeps its size after the deletion, and old data can stay readable
  in it until the space is used again.
- **Limitation:** search entries of files that an older app version had already dropped name no
  folder, so they stay in the database file. No search shows them.

## 14. References

- Module: [Library Browsing & Media Viewer](README.md)
- [Libraries](../11-settings-and-configuration/05-libraries.md) — separate collections of folders, and
  how to move a folder to another one
- [Folder media browsing](02-folder-media-browsing.md) — what selecting a folder produces
- [Media item actions](07-media-item-actions.md) — per-item counterpart of the folder row menu
- Recommended setup order: [`../JOURNEYS.md`](../JOURNEYS.md) (J-X1, step 1)
- Shared vocabulary: [`../GLOSSARY.md`](../GLOSSARY.md) — library root, folder tree, folder
  status indicator
