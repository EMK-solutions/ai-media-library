---
id: F-11-05
module: 11-settings-and-configuration
title: Libraries
status: shipped
last_reviewed: 2026-12-26
source_of_truth:
  - apps/desktop-media/src/renderer/components/library-profiles/
  - apps/desktop-media/src/renderer/actions/library-ui-actions.ts
  - apps/desktop-media/src/renderer/startup/LibraryOpenFailure.tsx
  - apps/desktop-media/electron/library-profiles/
related:
  - F-01-01
  - F-11-01
  - F-11-04
---

# Libraries

> Keep separate collections, for example family photos and scanned documents, and open one at a
> time.

## 1. Summary

A **library** is a separate collection with its own folders, albums and people. The app starts
with one, called **My library**. The user can add more, open another one, rename, remove and
restore them. Opening another library restarts the app. Libraries do not share anything that the
app learned about the files.

## 2. User stories

- **As a user with private and work files** I want to keep them apart, **so that** people and
  search results do not mix.
- **As a user with one collection** I want the app to stay as it was, **so that** I do not have
  to think about libraries.

This is not for searching several collections at once.

## 3. Scope

**In scope:** create, open, rename, remove and restore; the folder rule; a library that cannot be
opened; messages about damaged library files.

**Out of scope:** searching or running AI work across libraries; sharing people; switching without
a restart; splitting an existing library and keeping its AI results; choosing where a library is
stored.

**Per library and shared**

| Per library | Shared by all libraries |
|---|---|
| List of folders | All other settings |
| Catalog, AI results, search index, ratings | AI models |
| Albums, including recent albums | Place data (GeoNames) |
| People, people groups and faces | Cache |

**Handled elsewhere:** adding folders in
[Library roots & folder tree](../01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md);
files on disk in [App data locations](04-app-data-locations.md).

## 4. Sub-features

| ID | Sub-feature | What the user gets | Status |
|---|---|---|---|
| F-11-05.1 | Switcher | A button at the bottom of the navigation panel, beside **Settings** | shipped |
| F-11-05.2 | Manage libraries | A card in Settings | shipped |
| F-11-05.3 | Folder rule | A folder belongs to one library | shipped |
| F-11-05.4 | Recovery | A screen for a library that cannot be opened | shipped |
| F-11-05.5 | Messages | Warnings about damaged library files | shipped |

## 5. User journeys

### J-11-05-1 — Create a library

**Trigger:** **New library** in the switcher menu or in Settings.
**Preconditions:** fewer than 10 libraries.

1. The user enters a name and chooses **Create and open**.
2. The app restarts and opens the new, empty library.
3. The user adds folders with **Add library folder**.

**Outcome:** a new library is open.

**Alternate paths**

- Work is running → the dialog lists it and asks again (**Stop work and open**). Cancelling keeps
  the new library in the list, and the current one stays open.
- The name is empty, too long or already used → a message below the field.

### J-11-05-2 — Open another library

**Trigger:** the user picks a library in the switcher menu, or **Open** in Settings.

1. The dialog says **The app restarts.** The user confirms with **Open**.
2. If work is running, the dialog shows **This work is running and will be stopped:** with up to
   five items and a count of the rest. The button is now **Stop work and open**.
3. The app restarts into the chosen library.

**Failure paths**

- The library cannot be opened, or a file is still being written → a message in the dialog. The
  current library stays open. After the second case, work that was already stopped stays stopped.

### J-11-05-3 — Rename, remove and restore

**Trigger:** **Manage libraries** in the menu, or Settings → **Libraries**.

1. Rename (pencil icon) works for every library that is not removed.
2. Remove (cross icon) asks first. The library moves to the **Removed** group.
3. **Restore** brings it back at once. If its name is now used, a dialog asks for another one.

**Outcome:** the list matches what the user wants. No file is deleted.

### J-11-05-4 — A library cannot be opened

**Trigger:** the database of the library is missing or damaged, or the list of libraries cannot
be read.

1. A screen shows **Could not open the library**, the reason, and the data folder when known.
2. **Try again** restarts the app and opens the same library.
3. A button such as **Open “My library”** restarts into another library.

**Alternate paths**

- The list of libraries cannot be read → only **Try again** is offered.

### J-11-05-5 — Move a folder to another library

**Trigger:** a folder, for example with scanned documents, belongs in another library.
**Preconditions:** the folder was added with **Add library folder**. A subfolder cannot be removed
alone.

1. In the library that has the folder, the user chooses **Remove from library** in its menu. To take
   the files out of albums, people and search there, the user also turns on
   [the checkbox](../01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md#what-is-deleted).
   This is not possible later, because the folder cannot be added here again while the other library
   has it.
2. The user opens the other library and adds the folder there.
3. The app scans the folder. The user starts the AI analysis again.

**Outcome:** the folder is in the other library. The files did not move on disk.

**Alternate paths**

- The folder is added to the other library first → **This folder cannot be added**, because it still
  belongs to the first one (BR-7).
- The documents are in a subfolder → the user first moves them on disk into a folder outside the
  first library, then adds that folder to the other one.

## 6. Screens & UX

| Screen / view | How the user gets there | Key elements | Component |
|---|---|---|---|
| Switcher | Bottom of the navigation panel, beside **Settings** | Icon; with two or more libraries also the name | `apps/desktop-media/src/renderer/components/library-profiles/LibrarySwitcher.tsx` |
| Menu | Click the switcher | Libraries, **New library**, **Manage libraries** | `LibraryMenu.tsx` |
| Dialogs | Menu, Settings or adding a folder | Create, rename, restore, remove, open, blocked folder | `LibraryDialogs.tsx` |
| Libraries card | Settings, after the viewer card | Name, data folder and actions per library | `LibraryManagementSection.tsx` |
| Cannot open | At startup | Reason and buttons | `apps/desktop-media/src/renderer/startup/LibraryOpenFailure.tsx` |
| Messages | Above every section | Amber box | `LibraryNotices.tsx` |

**States**

| State | What the user sees |
|---|---|
| One library | Only the icon, labelled **Libraries** |
| Two or more | Icon and name, labelled **Library: {name}** |
| Restarting | **The app restarts by itself. If work or file changes are still running, this can take up to two minutes.** |
| At the limit | **New library** and **Restore** are disabled. **You can have at most 10 libraries.** |
| List cannot be read | The reason and **Try again** in the menu and the card |
| List loaded from backup | **The list of libraries was damaged and was loaded from its backup. The last change to it may be missing.** Can be closed. |
| Settings file was damaged | **The settings file was damaged, so all settings are back at their defaults. The app keeps a copy of the file.** Can be closed. |
| Settings could not be read | **The settings could not be read. Your saved settings and folders are safe, but changes are not saved now. Restart the app.** Stays. |
| Folder list was damaged | **The folder list of this library was damaged. Add its folders again. What the app knows about the files is kept.** Can be closed. |
| Folder changes not saved | **The folder list of this library could not be read, so folder changes are not saved. Restart the app. If that does not help, update it.** Stays. |

**UX notes**

- The switcher shows on every page, and also when the panel shows icons only.
- The menu works with the keyboard: arrows, Home, End, Escape and Tab.

## 7. Business rules

Paths below are under `apps/desktop-media/`.

| ID | Rule | Why it exists | Defined in |
|---|---|---|---|
| BR-1 | At most 10 libraries that are not removed, the first one included. | Keeps the list short. | `src/shared/library-profiles.ts` |
| BR-2 | A name has 1 to 60 characters and differs from other libraries that are not removed, ignoring letter case. | Libraries must be told apart. | same |
| BR-3 | Opening another library restarts the app and stops running work, a TV broadcast included. Listed work needs a confirmation. Automatic folder scans stop without being listed. | Work must not write into the wrong library. | `electron/library-profiles/switch-library.ts`, `running-work.ts` |
| BR-4 | The app first waits for ratings, rotations and duplicate deletions to finish writing files (up to 90 s). | A restart must not cut a file in half. | `switch-library.ts` |
| BR-5 | Removing hides a library and keeps all its files. The first library, the open one and the one that opens next cannot be removed. | Removal can be undone. | `library-operations.ts` |
| BR-6 | A library that was opened before and lost its database is an error. The app does not create an empty one in its place. This needs a list of libraries, so it does not apply before the first library was added or renamed. | An empty library would look like lost data. | `electron/startup/initialize-database.ts` |
| BR-7 | A folder that is the same as, inside of or above a folder of another library cannot be added. The message names that library. Removed libraries are ignored. | One file, one library. | `electron/library-profiles/root-overlap.ts` |
| BR-8 | The folder rule is checked again when settings are saved. Only the new foreign folder is left out. Folders already stored stay. | Automation cannot go around the dialog. | `electron/storage.ts` |
| BR-9 | If the folder list of another library cannot be read, it does not block. | A broken file elsewhere must not stop all new folders. | `electron/library-profiles/other-library-roots.ts` |

The folder messages are:

- **This folder is already in the library "X".**
- **This folder is inside (folder), which belongs to the library "X".**
- **This folder contains (folder), which belongs to the library "X".**

## 8. Settings & defaults

None. The **Libraries** card manages the list and has no **Reset to defaults**.

## 9. Data & persistence

| Data | Where | User-visible meaning |
|---|---|---|
| List of libraries | `libraries.json` and its backup | Written first when a library is created or renamed |
| Data of an added library | `libraries/<id>/` | Database, folder list and face crops |
| Data of the first library | The user data folder itself | No file moved when libraries arrived |

See [App data locations](04-app-data-locations.md).

## 10. Dependencies & failure modes

| Problem | What the user sees |
|---|---|
| Database of a library is missing or damaged | The cannot-open screen (J-11-05-4) |
| List of libraries is damaged, backup is good | The app starts and shows the backup message |
| List and backup are damaged, or written by a newer version | The cannot-open screen. Nothing is changed. |
| List and backup are both gone | The first library opens. Other libraries with a database show as **Recovered library**. Old names and removed states are lost. |
| Folder list of an added library cannot be read | The library opens without folders and shows the folder message |
| Folder list of a library is damaged | The library opens without folders and shows the damaged message. The next save keeps a copy of the damaged file. If no copy can be made, nothing is saved. |
| `media-settings.json` is damaged | The same for the first library. All shared settings are back at their defaults, for every library, and every library shows the settings message. If it is saved while an added library is open, the first library later opens without folders and without a message. |
| `media-settings.json` cannot be read | A short lock is waited out. If the app has already read the file in this run, it goes on with what it knows. Otherwise it shows the settings message and saves nothing until it restarts. |

## 11. Automatable actions & API surface

| Action / channel | Parameters | Intent |
|---|---|---|
| `createLibraryUiActions` | store, API | What the buttons call |
| `library-profiles:list`, `:get-open-library-id` | — | Read the list and the open library |
| `library-profiles:create`, `:rename`, `:remove`, `:restore` | ID, name | Change the list |
| `library-profiles:switch-to`, `:reopen` | ID, `stopRunningWork` | Restart into a library |
| `library-profiles:check-folder`, `:get-notices` | folder path | Folder rule and messages |

## 12. Quality & test coverage

| Type | Test | Covers |
|---|---|---|
| E2E | `apps/desktop-media/tests/e2e/library-profiles.spec.ts` | Libraries stay apart; running work; remove and restore; cannot open |
| E2E | `apps/desktop-media/tests/e2e/library-profiles-ui.spec.ts` | The same through the UI; folder rule; Settings by keyboard; messages |
| Unit | `apps/desktop-media/electron/library-profiles/` | List, switching, restart, folder rule |
| Component | `apps/desktop-media/src/renderer/components/library-profiles/` | Switcher, dialogs, card, messages |
| Component | `apps/desktop-media/src/renderer/startup/LibraryOpenFailure.test.tsx` | Cannot-open screen |

**Coverage gaps:** restarting a Linux AppImage and installing a pending update are not tested.

## 13. Known limitations & open questions

- **Limitation:** people are not shared. The same person must be named in each library.
- **Limitation:** a file moved into a folder of another library is analysed again there. Its
  albums and face names do not follow.
- **Limitation:** removing a library frees no disk space. There is no delete action.
- **Limitation:** AI results, albums and face names do not move with a folder to another library. The
  files are analysed again there.
- **Limitation:** removing a folder from a library keeps its records in the database, unless the user
  chooses to delete them. See
  [Library roots & folder tree](../01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md#what-is-deleted).
- **Limitation:** a link inside a folder that leads into another library is not found.
- **Limitation:** folders that overlapped before, or after restoring a library, stay in both.
- **Limitation:** a server that does not answer within 2 seconds is compared by spelling only.
  While two such folders do not answer, this is true for every new folder, for about 20 seconds.
- **Limitation:** a switch that is under way cannot be cancelled.
- **Limitation:** two app windows can show different libraries. The last switch decides what opens
  next, and an open menu does not follow changes made in the other window.

## 14. References

- Module: [Settings & Configuration](README.md)
- [Glossary](../GLOSSARY.md) — library and library root
- Implementation history:
  [multiple libraries plan](../../IMPLEMENTATION-LOG/features/2026-12_multiple-libraries/master-plan.md)
