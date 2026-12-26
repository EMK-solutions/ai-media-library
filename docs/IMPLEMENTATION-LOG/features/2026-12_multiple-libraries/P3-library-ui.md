# P3 — Library switcher and management

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P1 and P2 gave each library its own database and folders, and `window.desktopApi.libraryProfiles` to list, create, rename, remove, restore, switch and reopen. This phase adds the UI, the check that a folder belongs to one library only, and the docs.

Decided by the user: it is called "Library" on screen. Removing hides a library, keeps its files and can be undone. At most 10. A folder that is in, inside or above a folder of another library is blocked, and the message names that library. Removed libraries are ignored. The UI stays clean: no obvious labels next to icons, and an icon that stands alone is sized like its neighbours.

Rules: [CLAUDE.md](/CLAUDE.md) (sections 2 and 3), [desktop AGENTS.md](/apps/desktop-media/AGENTS.md) (Styling, Automatable Actions, Navigation), [media-viewer AGENTS.md](/packages/media-viewer/AGENTS.md). Paths are relative to `apps/desktop-media/` unless they start with `docs/` or `packages/`; `R/` means `src/renderer/`.

Facts:

- The app has only a dark theme (`class="dark"` is fixed). The smallest window is 1024x720.
- After `ok: true` of `switchTo` or `reopen` the app exits, and the answer can get lost. So the busy state is set **before** the call and stays until the app is gone.
- `DesktopFoldersSidebarPanel` shows only while Folders is unfolded, never in the collapsed sidebar, and its box cuts off menus. The switcher therefore goes into the top row of the sidebar, beside the Collapse button (deviation 1).
- The sidebar has a section "Documents", and a library can have that name too. The switcher therefore stays outside `<nav>` and is read out as "Library: Documents".

## Design

### State: `R/stores/library-profiles-slice.ts`, in the desktop store

```ts
export type LibraryListState =
  | { status: "loading" }
  | { status: "ready"; libraries: LibraryProfileSummary[]; canAddLibrary: boolean }
  | { status: "failed"; message: string };
export type LibraryDialogState =
  | { kind: "create" }
  | { kind: "rename" | "remove" | "restore"; library: LibraryProfileSummary }
  | { kind: "switch"; library: LibraryProfileSummary; runningWork: RunningWorkItem[] }
  | { kind: "folder-blocked"; message: string };
export interface LibraryProfilesSlice {
  libraryProfiles: {
    list: LibraryListState;
    dialog: LibraryDialogState | null;
    nameDraft: string;
    /** Shown in the open dialog, else in the Settings card or the startup overlay. */
    error: { message: string; isNameProblem: boolean } | null;
    busy: "saving" | "restarting" | null;
    managementRequested: boolean;
  };
}
```

The slice holds state only, actions change it with `store.setState`. "Loading" is only the state before the first answer: a refresh keeps the old list on screen.

### Actions: `R/actions/library-ui-actions.ts`

`createLibraryUiActions(deps: { store: DesktopStore; api: LibraryProfilesApi }): LibraryUiActions`. It calls the P2 functions of `library-profile-actions.ts`. Components get it from `R/hooks/use-library-ui-actions.ts` (`useMemo` over the store and `window.desktopApi`).

| Action | Does |
|---|---|
| `loadLibraries(): Promise<void>` | Sets `list` |
| `openDialog(dialog: LibraryDialogState): void` | Clears `error`, sets `nameDraft` to `""` for create and to the library's name for rename and restore |
| `closeDialog(): void` | Does nothing while `busy` |
| `setNameDraft(name: string): void` | Also clears a name problem |
| `confirmDialog(): Promise<void>` | Runs the open dialog, see below |
| `restoreLibrary(library: LibraryProfileSummary): Promise<void>` | Restores at once. On `invalid-name` it opens the restore dialog with that error |
| `openLibraryNow(libraryId: string): Promise<void>` | For the startup overlay: `switchTo` with `{ stopRunningWork: true }`, no dialog |
| `retryOpen(): Promise<void>` | `reopen` |
| `requestManagement(): void`, `clearManagementRequest(): void` | Set `managementRequested` |

- Each action that changes something returns at once when `busy` is set, and sets `busy` before its first `await`. So nothing runs twice.
- `confirmDialog`: rename, remove and restore use `"saving"`, then reload the list and close. **Create switches right away**: after `ok` it reloads the list, changes the dialog to `{ kind: "switch", library, runningWork: [] }` without clearing `busy`, and calls `switchTo`. When that is refused, the library exists and the dialog offers to open it; Cancel leaves it in the list.
- Switch uses `"restarting"` and passes `stopRunningWork: true` only when the dialog already shows running work. On `running-work` it stores the items and clears `busy`, so the dialog asks again.
- `ok: true` of a switch or reopen changes nothing: `busy` stays.
- A failure sets `error` with the main process's `message`, clears `busy` and reloads the list. A rejected call uses `LIBRARY_TEXT.noAnswer`.

Every failure reason has a place:

| Reason | Where |
|---|---|
| `invalid-name` | Under the name field |
| `limit-reached` | "New library" and "Restore" are disabled beforehand, with the reason; else in the dialog or the card |
| `list-unavailable` | Listing: menu and Settings card, with "Try again". Else in the dialog |
| `save-failed`, `unknown-library`, `library-in-use`, `default-library`, `cannot-open`, `files-busy`, `already-open`, `restarting` | As a red `Notice` in the open dialog. Without a dialog: Settings card (restore) or startup overlay |

### Texts: `R/components/library-profiles/library-text.ts`, `LIBRARY_TEXT`

| Key | Text |
|---|---|
| `libraries` | Libraries |
| `openLibraryLabel(name)` | Library: {name} |
| `newLibrary` / `manage` | New library / Manage libraries |
| `loading` / `tryAgain` | Loading… / Try again |
| `limit` | You can have at most 10 libraries. (from `MAX_LIBRARY_PROFILES`) |
| `noAnswer` | The app did not answer. Try again. |
| `createBody` | It has its own folders, albums and people. The app restarts to open it. |
| `createConfirm` | Create and open |
| `namePlaceholder` / `nameLabel` | Name, for example Documents / Library name |
| `renameTitle(name)` / `rename` | Rename “{name}” / Rename |
| `removeTitle(name)` / `remove` | Remove “{name}”? / Remove |
| `removeBody` | It is hidden, and its files stay on disk. You can restore it in Settings. |
| `restoreTitle(name)` / `restore` | Restore “{name}” / Restore |
| `switchTitle(name)` / `open` | Open “{name}”? / Open |
| `switchBody` | The app restarts. |
| `runningWork` | This work is running and will be stopped: |
| `moreWork(count)` | and {count} more |
| `stopAndOpen` | Stop work and open |
| `restarting` | The app restarts by itself. If work or file changes are still running, this can take up to two minutes. |
| `blockedTitle` / `blockedBody` | This folder cannot be added / A folder can be in one library only. |
| `chooseAnother` | Choose another folder |
| `cardBody` | Each library has its own folders, albums and people. |
| `openNow` / `removed` | Open now / Removed |
| `failedTitle(name?)` | Could not open the library “{name}” / Could not open the library |
| `openOther(name)` | Open “{name}” |
| `listFromBackup` | The list of libraries was damaged and was loaded from its backup. The last change to it may be missing. |
| `foldersDamaged` | The folder list of this library was damaged. Add its folders again. What the app knows about the files is kept. |
| `foldersNotSaved` | The folder list of this library could not be read, so folder changes are not saved. Restart the app. If that does not help, update it. |

### Switcher: `R/components/library-profiles/LibrarySwitcher.tsx`

Props `{ collapsed: boolean; onOpenSettings: () => void }`. It reads everything else from the store, so the shared navigation plan can move it.

- Trigger: one `buttonClass({ variant: "ghost" })` button with the lucide icon `LibraryBig`, size 24 like the Collapse icon, `text-foreground`, `aria-haspopup="menu"` and `aria-expanded`. `title` equals `aria-label`.

| State | Expanded sidebar | Collapsed sidebar |
|---|---|---|
| One library, loading, or list failed | Only the icon, at the right end of the row. Label "Libraries" | Only the icon, below Expand |
| Two or more that are not removed | Icon, name (`truncate text-sm font-medium`), `ChevronDown` 16. Label "Library: {name}" | Icon with the name below it (`w-full truncate text-center text-xs`), same label |

So a user with one library sees one more icon, and finds "New library" in its menu and in Settings. No made-up library name appears on their screen.

- Menu, `LibraryMenu.tsx`: the existing `PopoverMenu` in a portal on `document.body`, `position: fixed`, 4px below the trigger, its left edge at the trigger and at least 8px from the window edge, `z-[1000] w-72 overflow-y-auto`, `maxHeight` up to 8px above the window bottom. On resize it is placed again, it does not close. Content:
  1. One `PopoverMenuRadio` per library that is not removed, in list order; the open one is selected. A click on it only closes the menu. A click on another one opens the switch dialog.
  2. `PopoverMenuSeparator`.
  3. `PopoverMenuItem` "New library" (`Plus`). At the limit it is disabled with `description={LIBRARY_TEXT.limit}`.
  4. `PopoverMenuItem` "Manage libraries" (`Settings`): `requestManagement()` and `onOpenSettings()`.
  - Loading: one disabled item "Loading…". Failed: a red `Notice` with the message, and an item "Try again" (`RotateCw`); no "New library".
- Opening the menu calls `loadLibraries()`, because another app window may have changed the list.
- Keyboard, `R/hooks/use-menu-keys.ts`: `useMenuKeys({ open, menuRef, triggerRef, onClose })`. On open the focus goes to the selected or first enabled item, else to the menu (`tabIndex = -1`). Arrow up and down wrap around, Home and End jump, Escape closes and focuses the trigger, Tab closes. A pointer press outside the menu and the trigger closes it.
- An item first focuses the trigger and then opens the dialog, so that closing the dialog returns the focus to the trigger.

### Dialogs: `R/components/library-profiles/LibraryDialogs.tsx`

**One** `ConfirmActionDialog` that stays mounted for all kinds, with `tone="default"`, `icon={LibraryBig}`, `open={dialog !== null}`, `isBusy={busy !== null}`. One instance keeps the focus return correct when create turns into switch. Rendered once in `App.tsx`. Prop `onChooseFolder: () => void`.

| Kind | Title | Body | Confirm button |
|---|---|---|---|
| create | `newLibrary` | `createBody`, name field | `createConfirm` |
| rename | `renameTitle` | name field | `rename` |
| restore | `restoreTitle` | name field | `restore` |
| remove | `removeTitle` | `removeBody` | `remove` |
| switch | `switchTitle` | `switchBody`; with running work `runningWork` and the first 5 labels as a list, then `moreWork` | `open`, or `stopAndOpen` |
| folder-blocked | `blockedTitle` | the message, `blockedBody` | `chooseAnother`: closes and calls `onChooseFolder` |

- While `busy === "restarting"`, the body is only `restarting`, in a `<p role="status">`. Both buttons are disabled and the confirm button spins.
- An error that is no name problem: `<Notice tone="failed">` as the last element, with `[overflow-wrap:anywhere]`.
- `LibraryNameField.tsx`: `{ value, problem, readOnly, onChange, onSubmit }`. A `<form>` with the shared `Input` (`aria-label={nameLabel}`, placeholder, `aria-invalid`, `aria-describedby`), and the problem below in `text-destructive` with `role="alert"`. It focuses and selects the field on mount and when a new problem appears (`useEffect`, runs after the `autoFocus` of Cancel). Enter submits. While busy it is read-only, not disabled, so it keeps the focus.
- `ConfirmActionDialog` (shared) gets one effect: when `isBusy` turns false while it is open and the focus is on `document.body`, it focuses Cancel. Escape does not close it, as in all questions today.

### Startup overlay: `R/startup/LibraryOpenFailure.tsx`

`DatabaseStartupOverlay` keeps the loading state and renders `<LibraryOpenFailure error={status.error ?? status.label} />` for `failed`. That one uses the store, `role="dialog"`, `aria-modal`, `aria-labelledby` and `aria-describedby` (the reason), and `useDialogFocus(true)`.

- Title `failedTitle`: with the name when the list is ready, has more than one library, and one of them has `isOpen`.
- Reason: `status.error` with `[overflow-wrap:anywhere]`. Below it the library's `folderPath` in `break-all font-mono text-xs`, unless the reason already contains it.
- Buttons, below each other, full width: "Try again" (`primary`, `retryOpen`), then `openOther(name)` (`secondary`, `openLibraryNow`) for each library that is not removed and not `isOpen`. The list scrolls above `max-h-60`.
- When the list is loading or cannot be read, only "Try again" shows. The reason then already names the list file.
- Busy: all buttons disabled, and `restarting` with a spinner in a `role="status"` line. `error` shows as a red `Notice`.
- `App.tsx` does not render `DesktopProductWelcomeLayer` while the stage is `failed`: the welcome slides (z 1100) would cover the overlay (z 200) and take its keyboard focus.

### Notices: `R/components/library-profiles/LibraryNotices.tsx`

First child of `<main>` in `DesktopAppMain.tsx`, so that they show in every section and with a collapsed sidebar. Without notices it renders nothing.

- New API method `getNotices(): Promise<LibraryNotice[]>` with `type LibraryNotice = "list-from-backup" | "folders-damaged" | "folders-not-saved"`. It reads no file. The first comes from `getActiveLibrary()` with `source === "backup"`, the second from `wereActiveLibraryRootsDamaged()`, the third from `isActiveLibraryRootsProtected()`.
- "Folders damaged": reading the settings of the open library, added or default, found a damaged folder list since the app started. A later save that replaces the list does not end it. The save renames the damaged file first, `media-settings.json` too, also when another library is open. When that fails, the save fails and the file stays.
- The protection starts during a read or a save of the settings. The component therefore asks on mount, when `persistedSettingsHydrated` becomes true, and after each `onSettingsSaved`. An error means no change.
- Each is a `<Notice tone="attention">` in a `role="status"` box. "List from backup" and "folders damaged" each have a close button (`X`, ghost, `iconSm`, label "Close message", local state). "Folders not saved" stays, because every change made now is lost.

### Folder check

`electron/library-profiles/root-overlap.ts`, no `electron` import:

```ts
export type FolderRelation = "same" | "inside" | "contains";
export interface RootOverlap { libraryName: string; libraryFolder: string; relation: FolderRelation }
/** How `folder` lies to `other`. null when they are apart. */
export function compareFolders(folder: string, other: string): FolderRelation | null;
/** Never throws. null when no other library has the folder. */
export async function findRootOverlap(userDataPath: string, folder: string): Promise<RootOverlap | null>;
export function describeRootOverlap(overlap: RootOverlap): string;
/** Keeps every stored folder. Drops new ones that belong to another library, with a warning. Never throws. */
export async function dropForeignRoots(userDataPath: string, storedRoots: readonly string[], roots: string[]): Promise<string[]>;
```

- `compareFolders` compares `getLibraryFolderKey` of both, and "inside" needs the key plus one separator (`\` when the key has a backslash or a drive letter, else `/`). This covers letter case on Windows, `D:\Doc` and `D:\Docs`, drive roots, `/`, and server paths.
- The spelling is compared first. Only for a folder where that finds nothing, links, mapped drives and other spellings are followed: it is compared again with the real paths of both sides. When a real path cannot be found in time, only the given spelling counts.
- Real paths, `electron/library-profiles/real-paths.ts`, `findRealPath(folder: string, isUrgent: boolean): Promise<string | null>`: a `realpath` call cannot be stopped, and on a server that is off it holds one of Node's 4 file threads for about 20 s. So at most 2 calls are unfinished in the whole process, and the folder being added goes before the folders of other libraries. An unfinished call is shared by later checks, a finished one is not kept. A check waits at most 2 s, counted from the start of the call, so the save after `checkFolder` does not wait for the same server again. While both calls are out of time, other folders count by their spelling at once.
- Other libraries: `loadLibraryRegistry`, without removed ones and without `getOpenLibraryId()`. The default library's folders come from `media-settings.json`, others' from `readLibraryRootsFile(file, [])`.
- **A library whose folder list cannot be read, or a list of libraries that cannot be read, does not block.** It gives a `console.warn`. Blocking every new folder because of another library's broken file would be worse than a folder in two libraries, which loses no data.
- Messages: same `This folder is already in the library "X".`; inside `This folder is inside <folder>, which belongs to the library "X".`; contains `This folder contains <folder>, which belongs to the library "X".`

It is enforced in two places:

1. **Before adding**: new API method `checkFolder(folderPath: string): Promise<{ ok: true } | { ok: false; message: string }>`, called by the renderer. This gives the message.
2. **When saving**: `writeSettings` runs `dropForeignRoots`, so that automation cannot go around the button. `saveSettings` always sends all settings, so the save is never refused: only the new, foreign folder is left out. Folders that are already stored always stay, also when they overlap. Stored folders are compared by `getLibraryFolderKey`. When the stored ones cannot be read or are damaged, nothing is dropped. For the target `keep` there is no check. Without a new folder, `dropForeignRoots` returns at once and reads no file, so other settings saves stay as fast as before.

`writeSettings` then returns `Promise<AppSettings>`, the settings as saved, and the `saveSettings` handler sends **that** to the windows, so a dropped folder also leaves the sidebar.

### How to check in the real app

- Pictures: `tests/visual/capture-libraries.spec.ts` with the library fixture and `capture` / `captureBothSizes` of `capture-helpers.ts` (1600x1000, and 1024x720 as `-small`). Run after `pnpm build`: `EMK_VISUAL_OUT_DIR=<temp folder> pnpm exec playwright test --config playwright.visual.config.ts tests/visual/capture-libraries.spec.ts`. It is not part of `test:visual:capture`, because its temp paths differ in every run. Look at every picture before the commit and give the folder to the lead.
- By hand: `pnpm dev` in `apps/desktop-media` with `EMK_DESKTOP_RENDERER_PORT=5300`, `EMK_E2E_SKIP_STARTUP_AI_MODELS_DOWNLOAD=1`, and `EMK_DESKTOP_USER_DATA_PATH` and `EMK_DESKTOP_RUNTIME_ROOT_PATH` set to **new temp folders**. Never start without them: the default is the user's real data. Never use the root `pnpm dev`.

## Steps

"Check command green" means the check in the master plan's Execution block. The two known `native-face-real-image` failures are expected.

### [x] P3.1a State and actions

- Files:
  - `R/stores/library-profiles-slice.ts` (create) and `R/stores/desktop-store.tsx` (change): the slice, composed like `createPipelineQueueSlice`.
  - `R/components/library-profiles/library-text.ts` (create): all texts of the table.
  - `R/actions/library-ui-actions.ts`, `R/hooks/use-library-ui-actions.ts` (create).
- Tests: `R/actions/library-ui-actions.test.ts` with a real store and a fake API:
  - list: ready, failed, rejected; a refresh keeps the old list until the answer
  - each kind of `confirmDialog`: arguments, and dialog closed and list loaded after success
  - create then switch: `busy` is never null in between; refused with `running-work` and with `files-busy`; Cancel afterwards keeps the library
  - switch: first call without `stopRunningWork`, the second with it; after `ok: true` `busy` stays and the dialog stays open
  - two calls in a row send one request; `closeDialog` while busy does nothing
  - restore at once; with a taken name it opens the dialog with the name problem
  - a failure and a rejected call set the message and clear `busy`
- Docs: none.
- Acceptance: check command green. Nothing visible.
- Parallel: no

### [x] P3.1b Switcher and dialogs

- Files:
  - `packages/media-viewer/src/main-app-sidebar.tsx` (change): optional prop `headerAccessory?: ReactNode`. With it, the Collapse button and the accessory share one row: button `w-9 shrink-0`, accessory in `flex min-w-0 flex-1 justify-end`. Collapsed: below each other, both centered and full width. Without it nothing changes.
  - `R/components/library-profiles/LibrarySwitcher.tsx`, `LibraryMenu.tsx`, `LibraryDialogs.tsx`, `LibraryNameField.tsx`, `R/hooks/use-menu-keys.ts` (create).
  - `R/components/popover-menu.tsx` (change): `PopoverMenuRadio` wraps its label in `<span className="min-w-0 flex-1 [overflow-wrap:anywhere]">`.
  - `R/components/ConfirmActionDialog.tsx` (change): the focus effect.
  - `R/components/DesktopAppSidebar.tsx` (change): prop `onOpenSettings`, passes `<LibrarySwitcher>` as `headerAccessory`.
  - `R/App.tsx` (change): load the list once on mount, pass `onOpenSettings={navigationActions.openSettings}`, render `<LibraryDialogs onChooseFolder={() => void folderTree.handleAddLibrary()} />` before the overlay.
  - `tests/e2e/fixtures/library-profiles-fixture.ts` (change): add `app(): ElectronApplication`, and `restartAfter(trigger: (page: Page) => Promise<void>, expectedStage?: "ready" | "failed"): Promise<Page>`, which registers the wait for `close`, runs the trigger, waits for the exit and starts again. `switchTo` uses it.
  - `tests/visual/capture-libraries.spec.ts` (create).
- Tests:
  - `LibrarySwitcher.test.tsx`: loading, failed, one and two libraries, and one plus a removed one, each expanded and collapsed: visible text and label. Menu: order, selected row, removed ones missing, limit, failed list with "Try again". A click on the open library opens no dialog. "Manage libraries" calls `onOpenSettings`.
  - `LibraryDialogs.test.tsx`: title, body and button per kind; the name field has the focus; Enter submits; name problem at the field and other errors as an alert; 7 running items show 5 and "and 2 more"; busy disables both buttons; the focus returns to the trigger after Cancel, also after create turned into switch.
  - `use-menu-keys.test.tsx`: each key, wrap around, disabled items skipped, press outside.
  - `ConfirmActionDialog.test.tsx` and `main-app-sidebar.test.tsx` (add): the focus after busy; both layouts of the accessory, and none.
- Docs: `AGENTS.md` and `.cursor/rules/desktop-media.mdc`: `useMenuKeys` for new menus.
- Acceptance: check command green, `sidebar-navigation.spec.ts` and `navigation-rules.spec.ts` unchanged and green. **In the real app before the commit**, pictures in both sizes of:
  1. one library: sidebar expanded, collapsed, and its open menu
  2. two libraries, "Documents" open: expanded in Folders and in People, collapsed in Albums, open menu
  3. a 60-character name without spaces: expanded, collapsed, menu
  4. ten libraries: open menu
  5. failed list (replace the handler): open menu
  6. dialogs: create empty, create with a name problem, switch, switch with 7 running items, switch busy (a handler that never answers), switch with a long `cannot-open` path

  By hand: create "Documents", see the restart and the empty library with "Add library folder", switch back with the keyboard only, and cancel a switch during a scan.
- Parallel: no

### [x] P3.2 Manage libraries in Settings

- Files:
  - `R/components/library-profiles/LibraryManagementSection.tsx` (create): `SettingsSectionCard` "Libraries", not advanced. Content: `cardBody`; one row per library that is not removed; "New library" (`buttonClass()`, `Plus`; at the limit disabled, with `limit` as text beside it); then, only when there are any, the heading `removed` (`text-xs text-muted-foreground`) and the removed rows. Loading, failed (red `Notice` with "Try again" as `action`) and `error` without an open dialog (red `Notice`).
  - `R/components/library-profiles/LibraryRow.tsx` (create): name (`font-medium [overflow-wrap:anywhere]`), below it `folderPath` (`break-all font-mono text-xs text-muted-foreground`), actions at the right:

    | Library | Actions |
    |---|---|
    | open | text `openNow` (`text-xs text-primary`), rename |
    | default, not open | "Open" button, rename |
    | other | "Open" button, rename, remove |
    | removed | "Restore" button; at the limit disabled with `title={limit}` |

    Rename (`Pencil`) and remove (`X`) are `ghost`, `iconSm` icons with `aria-label` "Rename “{name}”" and "Remove “{name}”". "Open" and "Restore" are `secondary`, `sm`, with the same kind of label.
  - `R/components/DesktopSettingsSection.tsx` (change): one import, and `<LibraryManagementSection />` directly after the media viewer card. `settings.spec.ts` needs the media viewer card to stay first.
  - When `managementRequested` is true, an effect opens the card (`ref.current.closest("details")`), scrolls it to the top, focuses its `<summary>` and calls `clearManagementRequest()`. `defaultOpen` cannot do this, because the card can be on screen already.
  - After removing or restoring, the row moves away with its focused button. The focus then goes to the card's `<summary>` (added by the lead).
- Tests: `LibraryManagementSection.test.tsx`: the actions of each row type; removed group only when needed; limit for new and restore; loading, failed, retry; error of a restore; a request opens and focuses the card, also when Settings is already open. `requestManagement` in `library-ui-actions.test.ts`.
- Docs: none, see P3.6.
- Acceptance: check command green. **In the real app before the commit**, pictures in both sizes: one library; three libraries plus one removed, with a long name; ten libraries; failed list; remove dialog; restore with a taken name. By hand: rename the open library and see the new name in the sidebar at once; remove and restore; "Manage libraries" from the menu, in Folders and in Settings.
- Parallel: no

### [x] P3.3a A library that cannot be opened

- Files: `R/startup/LibraryOpenFailure.tsx` (create), `R/startup/DatabaseStartupOverlay.tsx` (change), `R/App.tsx` (change: the welcome layer).
- Tests: `LibraryOpenFailure.test.tsx`: name with two libraries, none with one; the path only when the reason lacks it; other libraries without the removed and the failed one; list failed and still loading: "Try again" works; one click sends one request, and all buttons are disabled; a failure shows and the buttons work again; focus inside. `DatabaseStartupOverlay.test.tsx` (change): the failed case renders the new component inside a `DesktopStoreProvider`.
- Docs: none.
- Acceptance: check command green. **In the real app before the commit**, pictures in both sizes: missing database of "Documents" with one other library; the same with nine others; only the default library with a damaged database (text instead of SQLite); `libraries.json` and its backup damaged; busy. No text leaves the box. By hand in `pnpm dev`: rename the database file of the open library, start, "Try again" restarts into the same screen, put the file back, "Try again" opens it. No empty database appears, and `library-settings.json` keeps its bytes.
- Parallel: no

### [x] P3.3b Notices

- Files:
  - `src/shared/library-profile-ipc.ts` (change): `LibraryNotice`, channel `library-profiles:get-notices`, `getNotices`.
  - `electron/library-profiles/library-operations.ts` (change): `getLibraryNotices(): LibraryNotice[]`. `electron/ipc/library-profile-handlers.ts` and `electron/preload.ts` (change).
  - `R/components/library-profiles/LibraryNotices.tsx` (create), `R/components/DesktopAppMain.tsx` (change: first child of `<main>`, box `flex shrink-0 flex-col gap-2 px-4 pt-3`).
- Tests: `library-operations.test.ts`: none, backup, protected, both, failed library. `library-profile-handlers.test.ts`: the channel. `LibraryNotices.test.tsx`: nothing without notices; a notice that starts after a save; closing; a rejected call.
- Docs: none.
- Acceptance: check command green. **In the real app before the commit**, pictures in both sizes, in Folders and in People: `libraries.json` damaged with a good backup; `library-settings.json` of the open library with `"version": 2`; both together.
- Parallel: no

### [x] P3.4a Folder check in the main process

- Files:
  - `electron/library-profiles/shared-roots-file.ts` (create): move `readStoredSharedRoots` out of `storage.ts` as `readSharedRoots(userDataPath: string): Promise<string[] | null>`. `null` for a damaged file, `[]` for a missing file or field, throws when it cannot be read. `storage.ts` uses `?? []` where it keeps the shared folders, so nothing changes there.
  - `electron/library-profiles/root-overlap.ts` (create): as in Design.
  - `electron/storage.ts` (change): the check in `writeSettingsLocked`, and the new return value.
  - `electron/ipc/fs-handlers.ts` (change): send the returned settings.
  - `src/shared/library-profile-ipc.ts`, `electron/ipc/library-profile-handlers.ts`, `electron/preload.ts` (change): `checkFolder`, channel `library-profiles:check-folder`. A value that is not text gives `{ ok: true }`.
- Tests:
  - `root-overlap.test.ts`, `compareFolders` (must pass on Linux): same, parent, child, `D:\Doc` and `D:\Docs`, letter case for Windows paths but not for POSIX, `D:\` and `D:\Photos`, `/` and `/photos`, `\\server\share` and a folder in it, `/` instead of `\`, separator at the end, two drives.
  - `findRootOverlap` with real temp folders: no list file; default open and another one, and the other way round; removed and open library ignored; a link to a folder (`junction` on Windows); a folder that does not exist; missing, damaged, newer and unreadable settings file, and a damaged list: no overlap and a warning; `realpath` that never ends (fake timers).
  - `storage-library-roots.test.ts` (add): a save without a new folder reads no list of libraries and resolves no path; a new foreign folder is dropped while all other settings and folders are saved; an overlap that is already stored stays; with a damaged or unreadable stored list nothing is dropped; targets `shared`, `library-file` and `keep`; the returned value.
  - `library-profile-handlers.test.ts` (add): the channel.
- Docs: `AGENTS.md` and `.cursor/rules/desktop-media.mdc`: folders of a library are saved only through `writeSettings`, which leaves out folders of other libraries.
- Acceptance: check command green, and the Electron-as-Node run of `electron/library-profiles` and `electron/storage*.test.ts` without skipped tests.
- Parallel: yes, with P3.1a to P3.3a

### [x] P3.4b Tell the user about a blocked folder

- Files: `R/actions/library-folder-actions.ts` (create): `addLibraryFolder(deps: { store: DesktopStore; api: Pick<DesktopApi, "selectLibraryFolder" | "scanFolderMetadata" | "libraryProfiles"> }): Promise<void>`, the code of `handleAddLibrary` with the check between choosing and adding. When it is refused, it opens the `folder-blocked` dialog, adds nothing and scans nothing. A rejected check counts as refused, with `noAnswer`. `R/hooks/use-folder-tree-handlers.ts` (change) calls it.
- Tests: `library-folder-actions.test.ts`: cancelled; added with and without the scan setting; blocked; rejected; "Choose another folder" opens the picker again.
- Docs: none.
- Acceptance: check command green. **In the real app before the commit**, pictures in both sizes of the dialog for a folder inside another library's folder, with a long path. By hand: same, parent and child folder, and a mapped or `subst` drive.
- Parallel: no

### [x] P3.5 E2E through the UI

- Files: `tests/e2e/library-profiles-ui.spec.ts` (create). `package.json` (change): add it and `library-profiles.spec.ts` to `test:e2e:ci-smoke`.
- Tests, with the library fixture and `mockFolderDialog(libraryApp.app(), folder)`:
  1. **Create, first folder, switch back.** With one library the button is "Libraries". Create "Documents": the app restarts, the button is "Library: Documents", People and Folders are empty. Collapse the sidebar: the name is still there. Add a folder. Switch back through the menu: the first library's folder is there.
  2. **Running work.** Start a TV broadcast, choose the other library, confirm: the dialog names "TV broadcast". Cancel: the broadcast runs, `libraries.json` keeps its bytes, the focus is on the switcher. Do it again with "Stop work and open": the other library opens.
  3. **Blocked folder.** Library A has a folder. In "Documents", the same folder, its parent and a subfolder are refused, the message names library A, and no folder is added. After removing library "Trips", its folder can be added. A direct `saveSettings` with a foreign and a new folder stores only the new one, and the sidebar shows only that.
  4. **Failed library.** Rename the database of "Documents". The overlay shows the reason and "Try again", which leads to the same screen after the restart. "Open “My library”" works. No new database was created.
  5. **Settings.** Rename, remove and restore, by keyboard. The open library has no remove button.
  6. **Notices.** Damaged list with a good backup, and a folder list of version 2: both texts show, and adding a folder leaves that file unchanged.
- Docs: none.
- Acceptance: check command green. Both library specs pass twice in a row. Report how many seconds they add to the smoke run; its CI job stops after 45 minutes.
- Parallel: no

### [x] P3.6 Docs

- Files:
  - `docs/PRODUCT-FEATURES/11-settings-and-configuration/05-libraries.md` (create, from `_templates/FEATURE-TEMPLATE.md`, ID F-11-05, `shipped`). It must state: what is per library and what is shared (settings, AI models, place data); people are not shared; a file moved to a folder of another library is analysed again; switching restarts the app and stops running work; at most 10; removing keeps the files; what happens to a library that cannot be opened; the folder rule and its limits from "Risks" below; both notices.
  - Same folder: `README.md` (feature index, journey, entry point), `01-settings-screen.md` and `02-settings-ownership-index.md` (the new card), `04-app-data-locations.md` (`libraries.json`, `libraries/<id>/`, `library-settings.json`, what to back up; rule 1 says today that the database is always in `userData`).
  - `docs/PRODUCT-FEATURES/01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md`: new rule BR-12 for blocked folders.
  - `docs/PRODUCT-FEATURES/GLOSSARY.md`: "Library", and how it differs from "Library root".
  - `docs/END-USER-GUIDE/overview.md`: a short section "Separate libraries".
  - `docs/ROADMAP/desktop-media-database-location-and-profiles.md`: named libraries are done, a custom data folder is still open; answer the first two design questions.
  - `AGENTS.md` and `.cursor/rules/desktop-media.mdc`: where the library UI, its slice and its actions are. Say that the shared navigation plan must keep `LibrarySwitcher` when it replaces `DesktopAppSidebar`.
- Tests: none.
- Acceptance: every link works, and every on-screen text quoted in the docs equals `library-text.ts`.
- Parallel: no

Whole phase, by hand: a packaged Windows build as in P2.3, with temp folders: create "Documents", add a folder, scan, switch both ways and during the scan, and the failed library with "Try again".

## Risks and edge cases

- **Long switch.** Stopping jobs takes up to 10 s and file writes up to 90 s. The window is blocked for that time and says so. The switch cannot be cancelled then, because P2 has no way to do it. Closing the window still works.
- **Collapsed sidebar in a new library.** It is a shared setting, so "Add library folder" can be hidden after creating a library. A click on the Folders icon unfolds it, as today.
- **Folder check.** A link *inside* a folder that leads into another library is not found. Folders that overlapped before, or after restoring a library, stay in both. A server that does not answer within 2 s is compared by its spelling only. While two such calls are unfinished (about 20 s), that is true for every folder, also a local link.
- **Damaged folder list.** Such a library opens without folders, and the notice "folders damaged" says so until the app restarts. The first save replaces the list and keeps a copy of the damaged file. The user adds the folders again, and the analysis is still in the database. When `media-settings.json` is damaged and saved while another library is open, the default library has an empty list afterwards, and opening it later shows no notice. The copy is still there.
- **Two app windows.** Each shows its own library. The menu reads the list again when it opens, but an open menu does not follow changes.
- **Conflicts.** The shared navigation plan changes `App.tsx`, `DesktopAppSidebar.tsx` and `main-app-sidebar.tsx`. The edits there are a few lines.

## Deviations from the master plan

Accepted by the lead on 2026-12-26 under the user's auto-approved mode.

1. **P3.1: the switcher is in the sidebar's top row**, not in `DesktopFoldersSidebarPanel`. There it would disappear in the collapsed sidebar and whenever Folders is folded, and its menu would be cut off. It takes no store data as props, so the shared navigation plan can place it in its new frame. That plan's P4 needs a note.
2. **With one library, the switcher is only an icon.** The master plan shows the open library always.
3. **Steps P3.1, P3.3 and P3.4 are split in two**, to keep one commit small and the main process apart from the UI.
4. **P3.4 checks in two places**, and `writeSettings` leaves out foreign folders. The master plan names only `handleAddLibrary`, which automation can go around. `folder-path-matching.ts` is not reused, because it only finds equal paths. `getLibraryFolderKey` of P1 fits.
5. **Two new API methods**, `checkFolder` and `getNotices`.
6. **P3.5: an own spec file** for the UI. Both specs join the smoke run.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Checks by the lead, 2026-12-26** (a6141f6). The pictures of every screen were looked at before each UI commit. Packaged Windows build with temp folders, through the real buttons: create, switch both ways (about 2 s), switch during a scan of 4,000 photos, a missing database with "Try again" and no empty database created. On a copy of the real data (41,208 items): switch there and back, row counts, 2 folders, 5 albums and 61 people unchanged. A mapped network drive was not tested, only a `subst` drive.

**Round 1** (22ebeab..a6141f6).

| Kind | Finding | Result |
|---|---|---|
| blocking | A server that is off fills the file threads of Node, so a new folder reaches the disk only after about 20 s and can be lost | P3.fix (26660be): measured 23 s before, 2 s after |
| plan | A damaged folder list opens without folders and without a message | P3.fix, decided by the lead: new notice, and a copy of a damaged `media-settings.json` |
| nit 1 | E2E test 3 does not prove that the folder of a removed library is stored | P3.fix |
| nit 2 | A second click opens a second folder picker | P3.fix |
| nit 3 | The backup notice returns at every start until the list changes | Left open |
| nit 4 | Missing return types | P3.fix |

`dev` with the folder status change (d5c4355) was merged after the fix (a15e471). It had moved the `saveSettings` handler to its own file. The rule to send the settings as saved was carried over, with a test. On the merged code: typecheck, 2316 unit tests, 1110 Electron-as-Node tests, 55 smoke E2E tests and 7 picture tests pass. Known failures: the two `native-face-real-image` tests, and `spawn-live-console` in Electron-as-Node only.

**Round 2** (a6141f6..26660be). No blocking findings. Round 1 is closed, except nit 3. All four points below need a damaged settings file and are left open.

| Kind | Finding | Result |
|---|---|---|
| plan | `media-settings.json` is damaged and saved while an added library is open: the default library later opens without folders and without a notice. A copy is kept | Accepted by the lead, see Risks |
| nit 1 | The user repairs a damaged `media-settings.json` while the app runs: the next save replaces it without a copy (older than P3) | Left open |
| nit 2 | The damaged file is renamed before the new one is written. When that write fails, the next start has no notice | Left open |
| nit 3 | "Folders damaged" can show although the window still has all folders | Left open |
