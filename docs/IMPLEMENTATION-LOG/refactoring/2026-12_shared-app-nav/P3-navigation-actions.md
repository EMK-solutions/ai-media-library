# P3: Navigation state and actions in the desktop

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

Which view is open is held in 18 `useState` values and 4 refs in `apps/desktop-media/src/renderer/App.tsx`, and changed by about 25 handlers there. P4 replaces the sidebar with the shared panel, which needs three things from the app: paths for its destinations, one action per destination, and one owner of the section state. This phase builds them behind the current sidebar.

- **No visible change** in the renderer. The rules below describe today's behaviour, including its oddities. Keep all of them.
- **One intended change** in P3.4: web links open in the default browser instead of a second app window (see "Deviations").
- Work in `C:/EMK-Dev/worktrees/ai-media-library-shared-app-nav`, branch `feat/shared-app-nav-p3`, after P1 is merged. Paths below are relative to `apps/desktop-media/` unless they start with `docs/`. P1 changes class names in `App.tsx`, so find code by name, not by line.
- Rules: [CLAUDE.md](../../../../CLAUDE.md) (sections 1 to 3, Testing), [apps/desktop-media/AGENTS.md](../../../../apps/desktop-media/AGENTS.md) (Automatable Actions, file size limits).
- From earlier phases: nothing but the merged P1. P2 is only needed by P4.
- Check for every step: `pnpm typecheck && pnpm test`. Steps with E2E: in `apps/desktop-media` run `pnpm build` first, then `pnpm exec playwright test --config playwright.config.ts <spec>`.

## Today's rules

"Pinned by" names the test this phase adds: **T** `navigation-state.test.ts`, **M** `navigation-main-pane.test.ts`, **A** `navigation-actions.test.ts`, **MA** `main-pane-actions.test.ts`, **F** `folder-navigation-actions.test.ts`, **H** `use-desktop-navigation.test.tsx`, **E** `navigation-rules.spec.ts` and `navigation-rules-views.spec.ts`. Rules marked "checked" were also seen in the built app on 2026-12-25.

"Everything is closed" means: similar images and duplicates closed (pages back to 0), Documents and Insights deselected, library hub closed, dashboard path override and rotation scope cleared, main pane mode `media`, all three "opened from Insights" marks cleared.

### Opening a section

| # | Rule | Pinned by |
|---|---|---|
| R1 | Start: Folders active and unfolded, mode `media`, albums in `list`, search controls closed, smart kind `country-year-area`, sub view `month-area` | T |
| R2 | A click on Folders, Albums, People or Settings closes everything, then makes that section active (checked) | T, E |
| R3 | Albums keeps its last mode, for example an open smart album (checked). Coming from another section closes the album search controls. A click while Albums is already active keeps them | T, E |
| R4 | Expanded sidebar: the click unfolds the section and folds the others. A click on the unfolded section folds it, and the page stays (checked) | T, E |
| R5 | Collapsed sidebar: Folders and Albums expand the sidebar and always unfold (checked). People and Settings leave it collapsed and set "nothing unfolded" (checked) | A, E |
| R6 | Documents and Insights headers only fold and unfold. They open no page and close nothing (checked). Collapsed: they expand the sidebar and unfold | A, E |
| R7 | When the sidebar goes from collapsed to expanded, by any way, and a Documents or Insights page is active, its section unfolds. Runs in an effect after the commit | H |
| R8 | Oddity from R6 and R7: collapsed sidebar, Invoices & Receipts open, click on Insights unfolds **Documents** (checked) | H, E |
| R9 | An unknown section id does nothing | A |

### Opening a page

| # | Rule | Pinned by |
|---|---|---|
| R10 | Invoices & Receipts: everything is closed, the page opens, Documents unfolds, a collapsed sidebar expands. The active main section does not change | T, A |
| R11 | An Insights page: the same with Insights. The active main section stays, for example People below a hub (checked) | T, A |
| R12 | Insights with exactly one library root skips the hub: duplicates start a recursive scan, folder analysis opens the dashboard of the root, rotated images opens the review with subfolders (checked). No root or several: the hub opens (checked). One root of only spaces: no hub and nothing opens | A |
| R13 | A folder picked in the hub closes the hub and does the same as R12 for that folder (checked) | M, MA, E |
| R14 | Albums from the sidebar: everything is closed, Albums becomes active and unfolded (never folded), a collapsed sidebar expands. Create: no album selected, mode `create`. Album: mode `detail`. All albums: no album selected, mode `list`, search controls open. Smart album: no album selected, its kind, mode `smart`, search controls closed. Create and Album leave the search controls as they are | T, A |
| R15 | "All albums" can run twice for one click: `DesktopSidebarAlbumsSection` calls `onShowAlbumList` inside a state updater, which React repeats in development. The action must give the same result twice | A |
| R16 | A folder in the tree: everything is closed first, then the folder loads. Loading also sets mode `media` | F, E |

### Special views and their way back

| # | Rule | Pinned by |
|---|---|---|
| R17 | Dashboard from the tree, toolbar or a subfolder link: clears the path override and the "from Insights" mark and closes similar images, then loads the folder and, **after** the load has started, sets mode `folderAiSummary`. It does **not** close duplicates (checked: the dashboard stays hidden until duplicates are closed), Documents or Insights. E covers Insights through a subfolder link of its dashboard. With the Documents page open nothing on screen opens a dashboard, so only F covers Documents | M, F, E |
| R18 | Leaving the dashboard: mode `media`, override cleared. When it came from Insights: back to the Folder analysis hub, also with one library (checked) | M, E |
| R19 | Opening the rotation review or image edit suggestions stores the current mode as the way back, unless one of them is already open | M |
| R20 | Closing them restores the stored mode and clears the scope. A review opened from the dashboard returns to the dashboard, which keeps its override and its own "from Insights" mark. A review opened from Insights returns to the Wrongly rotated hub (checked) | M, E |
| R21 | R12 for rotated images: the reset to `media` happens **before** the way back is stored, so the way back is `media`, even when the dashboard was open before | A |
| R22 | The "Include subfolders" switch changes only the scope. The way back and the mark stay | M |
| R23 | A folder without media, but with subfolders, switches to the dashboard when its load completes, if the setting is on (`use-folder-images-stream.ts`). It does so also when the person has left Folders by then | unchanged code |

### Duplicates and similar images

| # | Rule | Pinned by |
|---|---|---|
| R24 | A scan stores **before** the request whether it came from Insights. Its view opens after the request is accepted, on page 0, and the progress dock unfolds. A refused request is logged and opens nothing | MA |
| R25 | A section opened while the request is pending clears the mark. The scan view still opens on top, and closing it then does not go to the hub | MA |
| R26 | A scan from the tree closes nothing. Its view covers the page, and closing it shows that page again (checked) | M, E |
| R27 | Closing duplicates: session gone, page 0, mark cleared. From Insights: back to the Duplicate files hub (checked) | M, E |
| R28 | A finished job fills the view only when it matches the waiting session, but always resets the page to 0. A job without result closes only the matching waiting session, and keeps the mark | M, H |
| R29 | Deleted files leave the shown result. When none of them is shown, nothing changes (new in P3, see "Deviations"). A waiting session does not change | M |
| R30 | Find similar closes everything, then opens at 90% on page 0. Another percentage resets the page to 0. Without a session it only resets the page. The active main section stays, so closing returns to it | M, MA |

What covers what in the main pane is decided in `DesktopAppMain.tsx` and is not touched.

### What depends on refs and order

- **All refs become state fields.** Handlers read and wrote the refs at call time. Transitions always get the latest state, so the result is the same.
- **State change and sidebar expansion belong to one synchronous call.** The effect of R7 reads both. With an `await` between them it would see the old page and unfold the wrong section.
- **Setter identity.** `useFolderImagesStream` has `setMainPaneViewMode` in its effect dependencies. A new function on each render would subscribe again and drop waiting photo batches. `DesktopAlbumsWorkspace` calls `onSearchControlsOpenChange(false)` in an effect. Setters and actions therefore keep their identity for the life of the component.
- **Same value, same state object.** React skips a render only then. The effect above sets `false` repeatedly.

## Design

Section state is one object. Pure functions change it. Actions combine such functions with the store and IPC. A hook holds the object. Nothing below `hooks/` imports React values (type imports are fine).

| File (under `src/renderer/`) | Holds |
|---|---|
| `types/navigation-types.ts` | Types |
| `lib/navigation-path.ts` | State to destination, destination to path and back |
| `lib/navigation-state.ts` | Start state, section and page transitions, unfolding, field setter |
| `lib/navigation-main-pane.ts` | Dashboard, rotation review, duplicates, similar images |
| `actions/main-pane-actions.ts` | Actions for the special views |
| `actions/navigation-actions.ts` | One action per destination, and the header click of the current sidebar |
| `actions/folder-navigation-actions.ts` | Folder and folder dashboard, which need the folder tree handlers |
| `hooks/use-desktop-navigation.ts` | Owns the state |

### Types

```ts
export interface DesktopNavigationState {
  primarySection: PrimarySidebarSectionId;
  /** Unfolded section of the current sidebar. Goes away with it. */
  expandedSidebarSection: ExpandedSidebarSectionId | null;
  documentsSubSection: DocumentsSidebarSubSection | null;
  insightsSubSection: InsightsSidebarSubSection | null;
  /** The page of `insightsSubSection` that asks for a library folder. Replaces three booleans. */
  insightsHubOpen: boolean;
  mainPaneViewMode: MainPaneViewMode;
  mainPaneReturnTarget: MainPaneViewMode;
  rotationReviewScope: RotationReviewScope | null;
  folderAiSummaryPathOverride: string | null;
  dashboardOpenedFromInsights: boolean;
  rotationReviewOpenedFromInsights: boolean;
  duplicateScanLaunchedFromInsights: boolean;
  albumWorkspaceMode: AlbumWorkspaceMode;
  albumSearchControlsOpen: boolean;
  smartAlbumRootKind: SmartAlbumRootKind;
  yearAreaSubView: SmartAlbumYearAreaSubView;
  similarImagesSession: SimilarImagesSession | null;
  similarImagesPage: number;
  duplicateFilesSession: DuplicateFilesSession | null;
  duplicateFilesPage: number;
}
export type NavigationTransition = (state: DesktopNavigationState) => DesktopNavigationState;
export type UpdateNavigation = (transition: NavigationTransition) => void;

export type NavigationDestination =
  | { id: "folders" } | { id: "albums" } | { id: "people" } | { id: "settings" }
  | { id: "smart-album"; rootKind: SmartAlbumRootKind }
  | { id: DocumentsSidebarSubSection }
  | { id: InsightsSidebarSubSection };
```

One hub flag is enough: today at most one hub is open, and it always belongs to the active Insights page.

### Paths

| Destination | Path |
|---|---|
| `folders`, `albums`, `people`, `settings` | `/folders`, `/albums`, `/people`, `/settings` |
| `smart-album` | `/albums/smart/<kind>` |
| `invoices-receipts` | `/documents/invoices-receipts` |
| `folder-analysis-status`, `wrongly-rotated-images`, `duplicate-files` | `/insights/<id>` |

```ts
export function navigationPath(destination: NavigationDestination): string;
/** Null for a path that is not a page of the app. A trailing slash is accepted. */
export function parseNavigationPath(path: string): NavigationDestination | null;
export function currentDestination(state: Pick<DesktopNavigationState,
  "primarySection" | "documentsSubSection" | "insightsSubSection" | "albumWorkspaceMode" | "smartAlbumRootKind">): NavigationDestination;
```

- `currentDestination`: Documents page, else Insights page, else a smart album when Albums is active in mode `smart`, else the main section. Dashboard, rotation review, duplicates and similar images do not change it.
- A selected folder and a selected album have no path. They are store state, and the tree and the album list mark them.
- `parseNavigationPath` compares with the paths of all destinations. The list of smart kinds comes from a `Record<SmartAlbumRootKind, true>`, so a new kind does not compile until it is added. No URL parsing: the shared panel passes the `href` as written.

### Transitions

All are pure, and return the same object when nothing changes. "Close everything" is `closeAllViews`. It leaves `mainPaneReturnTarget`, the album fields and the unfolded section alone.

`lib/navigation-state.ts`:

| Export | Result |
|---|---|
| `INITIAL_NAVIGATION_STATE` | R1. Return target `media`, all else null, false or 0 |
| `closeAllViews(state)` | See above |
| `showPrimarySection(state, section)` | `closeAllViews`, R3, `primarySection` |
| `showAlbumsView(state, view)` | R14 without the store part and without unfolding. `view: { mode: "list" \| "create" \| "detail" } \| { mode: "smart"; rootKind: SmartAlbumRootKind }` |
| `showDocumentsPage(state, page)` | `closeAllViews`, then the page |
| `showInsightsPage(state, page, hubOpen)` | `closeAllViews`, then page and hub |
| `unfoldSidebarSection(state, section)` | Sets it. `section` may be null |
| `toggleSidebarSectionFold(state, section)` | R4 |
| `unfoldActiveSidebarSection(state)` | R7. Documents before Insights, else unchanged |
| `withNavigationField(state, key, next)` | Generic over `K extends keyof DesktopNavigationState`, `next: SetStateAction<DesktopNavigationState[K]>`. Same object when `Object.is` |

`lib/navigation-main-pane.ts`:

| Export | Result |
|---|---|
| `showInsightsDashboard(state, folderPath)` | Hub closed, mark set, override, mode `folderAiSummary` |
| `prepareFolderDashboard(state)` | First part of R17: override and mark cleared, similar images closed |
| `closeDashboard(state)` | R18 |
| `showRotationReview(state, { scope, fromInsights })` | R19, scope, mark = `fromInsights`. Closes the hub when `fromInsights` |
| `showImageEditSuggestions(state)` | R19, scope null. Mark unchanged |
| `closeMainPaneView(state)` | R20 |
| `markDuplicateScan(state, fromInsights)` | Mark. Closes the hub when `fromInsights` |
| `showDuplicateScan(state, session)` | Session of kind `scanning`, page 0 |
| `applyDuplicateScanResult(state, { jobId, bundleId, result })` | R28. Match with `duplicateScanSessionMatchesJobFinished` |
| `endDuplicateScan(state, { jobId, bundleId })` | R28 |
| `removeDeletedDuplicates(state, mediaItemIds)` | R29, with `filterDuplicateScanPayloadAfterMediaDeleted` |
| `closeDuplicateFiles(state)` | R27 |
| `showSimilarImages(state, { sourcePath, minSimilarity })` | R30 |
| `changeSimilarImagesMinSimilarity(state, minSimilarity)` | R30 |
| `closeSimilarImages(state)` | Session null, page 0 |

### Actions

```ts
// actions/main-pane-actions.ts
export interface MainPaneActions {
  checkDuplicateFiles: (request: { folderPath: string; recursive: boolean; fromInsights: boolean }) => Promise<void>;
  closeDuplicateFiles: () => void;
  removeDeletedDuplicates: (mediaItemIds: readonly string[]) => void;
  openInsightsDashboard: (folderPath: string) => void;
  closeDashboard: () => void;
  openRotationReview: (request: { folderPath: string; includeSubfolders: boolean; fromInsights: boolean }) => void;
  openImageEditSuggestions: () => void;
  closeMainPaneView: () => void;
  findSimilarImages: (sourcePath: string) => void;
  changeSimilarImagesMinSimilarity: (minSimilarity: number) => void;
  closeSimilarImages: () => void;
}
export function createMainPaneActions(deps: {
  update: UpdateNavigation;
  onDuplicateScanStarted: () => void;
}): MainPaneActions;

// actions/navigation-actions.ts
export interface NavigationActions {
  openFolders: () => void;
  openAlbums: () => void;
  openPeople: () => void;
  openSettings: () => void;
  openAlbumList: () => void;
  openAlbumCreation: () => void;
  openAlbum: (albumId: string) => void;
  openSmartAlbum: (rootKind: SmartAlbumRootKind) => void;
  openInvoicesReceipts: () => void;
  openFolderAnalysisStatus: () => void;
  openWronglyRotatedImages: () => void;
  openDuplicateFiles: () => Promise<void>;
  openDestination: (destination: NavigationDestination) => void;
  /** Header click of the current sidebar. Goes away with it. */
  toggleSidebarSection: (sectionId: string) => void;
}
export function createNavigationActions(deps: {
  store: DesktopStore;
  update: UpdateNavigation;
  mainPane: MainPaneActions;
}): NavigationActions;

// actions/folder-navigation-actions.ts
export interface FolderNavigationActions {
  openFolder: (folderPath: string) => Promise<void>;
  openFolderDashboard: (folderPath: string) => void;
}
export function createFolderNavigationActions(deps: {
  update: UpdateNavigation;
  folderTree: {
    handleSelectFolder: (folderPath: string) => Promise<void>;
    handleOpenFolderAiSummary: (folderPath: string) => void;
  };
}): FolderNavigationActions;
```

- Actions read `sidebarCollapsed` and `libraryRoots` with `store.getState()` when they run.
- `openFolders`, `openAlbums`, `openPeople`, `openSettings` change only the page (R2, R3). Folding (R4, R5) is in `toggleSidebarSection`, which calls them first.
- The other open actions call a local helper `revealSidebarSection(section)` right after the page change, as today before the album selection and before the view or scan of a single library root starts: `unfoldSidebarSection`, then `setSidebarCollapsed(false)` when collapsed. Comment on it: it belongs to the current sidebar and goes away with it. P4 then deletes one helper and its calls.
- `openAlbum` calls `selectAlbum(albumId)` in the store. The sidebar has already done so. Twice gives the same state, as for smart albums today.
- `findSimilarImages` uses the existing `createSimilarImagesActions`, which has the default of 0.9.
- `checkDuplicateFiles`: `markDuplicateScan`, `enqueueFolderDuplicateScan`, then `showDuplicateScan` and `onDuplicateScanStarted`, or the log line `[duplicate-scan] <error>` through `window.desktopApi._logToMain`.
- `openFolder`: `showPrimarySection(state, "folders")`, then `handleSelectFolder`. Setting the section is new and not visible today, because the tree only shows while Folders is active. In the shared panel the tree shows beside other pages.
- `openFolderDashboard`: `prepareFolderDashboard`, then `handleOpenFolderAiSummary`.

### Hook

```ts
export interface NavigationSetters {
  setMainPaneViewMode: Dispatch<SetStateAction<MainPaneViewMode>>;
  setRotationReviewScope: Dispatch<SetStateAction<RotationReviewScope | null>>;
  setAlbumWorkspaceMode: Dispatch<SetStateAction<AlbumWorkspaceMode>>;
  setAlbumSearchControlsOpen: Dispatch<SetStateAction<boolean>>;
  setYearAreaSubView: Dispatch<SetStateAction<SmartAlbumYearAreaSubView>>;
  setSimilarImagesPage: Dispatch<SetStateAction<number>>;
  setDuplicateFilesPage: Dispatch<SetStateAction<number>>;
}
export interface DesktopNavigation {
  state: DesktopNavigationState;
  update: UpdateNavigation;
  actions: NavigationActions;
  mainPane: MainPaneActions;
  setters: NavigationSetters;
}
export function useDesktopNavigation(opts: {
  setProgressPanelCollapsed: (collapsed: boolean) => void;
}): DesktopNavigation;
```

- `useState(INITIAL_NAVIGATION_STATE)`. `update` is its setter. `actions`, `mainPane` and `setters` come from `useMemo` over `store` and `setProgressPanelCollapsed`, both stable.
- It holds the effect of R7, moved from `use-app-store-side-effects.ts`, and `useFolderDuplicateScanLifecycle`.

### Guard for links (P3.4)

Tested in the project's Electron 38.8.4, from `file://` and from `http://localhost`:

| Case | What happens without a guard |
|---|---|
| Link with `target="_blank"`, `window.open` | A second Electron window with the web page. **Not** the default browser. It gets no preload |
| Ctrl-click on a link | The same, also for an in-app path such as `/folders` |
| Plain link `/folders` | The app leaves its page: `file:///C:/folders` |
| `location.reload()`, used by the Vite dev server | Fires `will-navigate` with the address of the page. Blocking it breaks reloads |
| `webContents.reload()`, View menu, `loadURL` and `loadFile`, also after a crash | No `will-navigate`. A guard cannot break them |
| A `#hash` link | No `will-navigate` |

Links in use: license links (`ai-models-reference-sheet.tsx`), the address in guided slides (`guided-content-block.tsx`), the Ollama button (`openOllamaInstallDocInBrowser`, `window.open`). All are `https` with a new window. Help menu and updater call `shell.openExternal` in the main process and do not pass the guard.

```ts
// electron/navigation-guard.ts
/** Same protocol, host and path. Query and hash do not count, so a reload is allowed. */
export function isAppPageUrl(targetUrl: string, currentUrl: string): boolean;
/** The address for the default browser, or null when it must not be opened. */
export function externalBrowserUrl(targetUrl: string, currentUrl: string): string | null;
export function installNavigationGuard(
  webContents: Pick<WebContents, "getURL" | "on" | "setWindowOpenHandler">,
  openExternal: (url: string) => Promise<void>,
): void;
```

- Compare with `webContents.getURL()`, not with a path built by hand: Chromium has then encoded both the same way (spaces, drive letter), and the dev port may vary.
- `externalBrowserUrl`: only `http:` and `https:`, and only another origin than the current page. So a ctrl-click on an in-app link in dev does not open a browser tab on `localhost`, and other protocols cannot start programs.
- New window: always `{ action: "deny" }`. Open an external address first. A rejected `openExternal` is logged with `console.warn`.
- `will-navigate`: allow `isAppPageUrl`, else `preventDefault()` and `console.warn`. It opens nothing. This also stops a file dropped on the window from replacing the app.

## Steps

### [x] P3.0 Pin today's behaviour in E2E

Added step. Written and green **before** the code moves, so the same spec proves "no visible change" after P3.3.

- Files: `tests/e2e/navigation-rules.spec.ts` (no library), `tests/e2e/navigation-rules-views.spec.ts` (with libraries), `tests/e2e/fixtures/navigation-rules-helpers.ts` (create). Not added to `test:e2e:ci-smoke`.
- Notes: use `mainDesktopSidebar`, `mockFolderDialog`, `createTestImageFolder` as in `insights-section.spec.ts`. Section state is `aria-expanded` of the header button. Invoices & Receipts opens a guide on the first visit: close it with the button "Close guide" before other clicks. Tree menu: right-click the root row, then menu items in `[data-sidebar-tree-menu]`. Duplicates: "Find duplicates", then "Start".
- Tests:
  1. No library: Albums unfolds and folds on the second click with the page still shown (R4). Insights and Documents headers fold and unfold, Folders page stays (R6).
  2. No library, collapsed: People and Settings stay collapsed, show their page and leave nothing unfolded. Folders, already unfolded before, and Albums expand and unfold (R5). Documents and Insights expand and unfold, Folders page stays (R6).
  3. No library: Invoices & Receipts open, collapse, click Insights: Documents is unfolded (R8). Comment that this is an oddity of the old sidebar.
  4. No library: a smart album stays open after Folders and back to Albums. With one album, the album search stays open on another click on Albums, and is closed after Folders and back (R3).
  5. One library: Insights "Folder analysis status", "Back to images" shows the hub, Folders leaves it (R2, R18). "Wrongly rotated images", close, shows the hub (R20), Settings leaves it (R2).
  6. One library, coverage reports one rotated image (IPC handler replaced, because the rotation model is not available): Insights "Folder analysis status", open the review from the dashboard, close it: the dashboard again. "Back to images": the hub (R18, R20).
  7. One library: duplicates from the tree, then "Dashboard" from the tree: duplicates still shown, closing them shows "Folder analysis summary", the title for a folder without subfolders (R17, R26). Duplicates again, People: People shown (R2).
  8. Two libraries, People active: "Duplicate files" shows the hub, pick one, back to the hub (R11, R13, R27). Open Folders, start duplicates from the tree, click a folder in the tree: duplicates closed, photos shown (R16).
  9. One library with subfolders: Insights "Folder analysis status", "Subfolders", open a subfolder: its dashboard. Collapse and expand the sidebar: Insights unfolds, so its page is still active. "Back to images": photos, no hub (R17).
- Docs: none
- Acceptance: the spec passes on the code before P3.1. `git diff` shows no change under `src/` or `electron/`.
- Parallel: no

### [x] P3.1 Types and paths

- Files: `types/navigation-types.ts` (create), `lib/navigation-path.ts` (create).
- Tests: `lib/navigation-path.test.ts`: the path of every destination in the table. Path and back gives the same destination, for all, including all six smart kinds. Trailing slash accepted. Null for `""`, `/`, `/albums/smart/unknown`, `/insights`, `/documents`, `/folders/x`, `/albums/smart/constructor`. `currentDestination`: each main section, Documents before the main section, each Insights page, `smart-album` only when Albums is active (mode `smart` with People active gives `people`), album modes `list`, `create` and `detail` give `albums`.
- Docs: none
- Acceptance: check passes. Nothing imports the new files yet.
- Parallel: no

### [x] P3.2a State transitions

- Files: `lib/navigation-state.ts` (create), `lib/navigation-main-pane.ts` (create). Each at most 150 lines.
- Tests:
  - `lib/navigation-state.test.ts`: R1, R2 (from a state with every view open), R3 (three cases), R4 (unfold, fold, switch), R7 (documents, insights, neither), R10, R11, R14 (four views, search controls per view). `closeAllViews` leaves the album fields, the unfolded section and the active section. `withNavigationField` with value, with function, same object for the same value.
  - `lib/navigation-main-pane.test.ts`: R13 (hub closed), R17, R18 (with and without mark), R19 (from `media`, from the dashboard, with a review already open), R20 (all three ways back), R22 through `withNavigationField`, R26, R27 (both), R28 (match by job id, by bundle id when the job id is null, no match, `ready` session, page reset without match, mark kept), R29, R30 (with and without session).
  - Every transition with input frozen by `Object.freeze`, so a change in place fails.
- Docs: none
- Acceptance: check passes. Each R number of the T and M columns is in a test name.
- Parallel: no

### [x] P3.2b Actions

- Files: `actions/main-pane-actions.ts`, `actions/navigation-actions.ts`, `actions/folder-navigation-actions.ts` (create). Each at most 150 lines. None imports a React value.
- Tests: use `createDesktopStore()` and a small harness (`let state = INITIAL_NAVIGATION_STATE; const update = (t) => { state = t(state); }`). Mock `./duplicate-files-actions` with `vi.mock`, and stub `window.desktopApi` with `_logToMain` (Vitest runs in Node here, so use `vi.stubGlobal("window", …)`).
  - `navigation-actions.test.ts`: R5 (four sections), R6 (expanded and collapsed), R9, R10, R11, R12 (none, one, several, blank root, for all three pages), R14 (store selection too), R15 (`openAlbumList` twice), R21. A collapsed sidebar expands after each open action except `openFolders`, `openAlbums`, `openPeople`, `openSettings`. `openDestination` reaches the right state for every destination.
  - `main-pane-actions.test.ts`: R13, R24 (mark set while the request is pending, view after it, `onDuplicateScanStarted` once, refused request logs and opens nothing), R25 (request held open, `closeAllViews` in between, then resolved and closed: no hub), R30.
  - `folder-navigation-actions.test.ts`: R16, `openFolder` changes the state before `handleSelectFolder` is called, and makes Folders active. `openFolderDashboard` leaves an open duplicates session, Documents and Insights alone (R17), and calls the handler once.
- Docs: none
- Acceptance: check passes. `App.tsx` is unchanged.
- Parallel: no

### [x] P3.3 Hook, and `App.tsx` uses it

- Files:
  - `hooks/use-desktop-navigation.ts` (create, at most 200 lines).
  - `hooks/use-app-store-side-effects.ts` (change): remove the widening effect, `prevSidebarCollapsedRef` and the options `sidebarCollapsed`, `documentsSubSection`, `insightsSubSection`, `setExpandedSidebarSection`.
  - `components/DesktopSidebarAlbumsSection.tsx`, `components/DesktopAppSidebar.tsx` (change): `onAlbumSelected` becomes `(albumId: string) => void`, called with the id. Nothing else changes in them.
  - `App.tsx` (change): call `useDesktopNavigation({ setProgressPanelCollapsed })` before `useFolderImagesStream` and `useFolderTreeHandlers`, and pass `setters.setMainPaneViewMode` to both. Build `createFolderNavigationActions({ update, folderTree })` in a `useMemo` over `update` and `folderTree`. Remove all navigation state, refs and handlers. `progressPanelCollapsed`, quick filters, TV, viewer and the recent albums stay in `App.tsx`.
  - Props of `DesktopAppSidebar` and `DesktopAppMain` keep their names:

| Prop | Value |
|---|---|
| `onSectionToggle` | `actions.toggleSidebarSection` |
| `onCreateAlbum`, `onAlbumSelected`, `onSmartAlbumSelected`, `onShowAlbumList` | `openAlbumCreation`, `openAlbum`, `openSmartAlbum`, `openAlbumList` |
| `onOpenInsightsDuplicateFiles` | `() => void actions.openDuplicateFiles()` |
| `onOpenInsightsFolderAnalysis`, `onOpenInsightsWronglyRotatedImages`, `onOpenInvoicesReceipts` | `openFolderAnalysisStatus`, `openWronglyRotatedImages`, `openInvoicesReceipts` |
| `folderTree` | `{ ...folderTree, handleSelectFolder: openFolder, handleOpenFolderAiSummary: openFolderDashboard, handleCheckDuplicateFiles }`, the last with `fromInsights: false` |
| `isInsights…HubOpen` (three) | `insightsHubOpen` and the matching `insightsSubSection` |
| `onCheckDuplicateFilesFromInsightsHub` | `checkDuplicateFiles` with `recursive: true`, `fromInsights: true` |
| `onOpenFolderAiSummaryFromInsightsHub` | `openInsightsDashboard` |
| `onOpenWronglyRotatedFromInsightsHub`, `onOpenRotationReview` | `openRotationReview` with `includeSubfolders: true, fromInsights: true`, and with `fromInsights: false` |
| `onCloseSpecialMainPaneView`, `onFolderAiSummaryClosed` | `closeMainPaneView`, `closeDashboard` |
| `onFindSimilar`, `onSimilarImagesMinSimilarityChange`, `onCloseSimilarImages` | `findSimilarImages`, `changeSimilarImagesMinSimilarity`, `closeSimilarImages` |
| `onCloseDuplicateFiles`, `onDuplicateFilesDeletedMediaItems` | `closeDuplicateFiles`, `removeDeletedDuplicates` |
| `set…` and page change props | `setters` |

- Tests:
  - `hooks/use-desktop-navigation.test.tsx` (`// @vitest-environment jsdom`, `renderHook` in `StrictMode` and `DesktopStoreProvider`, stubbed `window.desktopApi` with `pipelines.onLifecycle`): R7 (Documents, Insights, no page). R8. Collapsed with an Insights page active, `toggleSidebarSection("folders")`: Folders is unfolded, not Insights. R28 through a `job-finished` event, also cancelled. `update`, `actions`, `mainPane` and every setter are the same objects after several state changes. Setting the same value does not render again. A pending scan opens the view and calls `setProgressPanelCollapsed(false)`.
  - `components/DesktopSidebarAlbumsSection.test.tsx` (change): `onAlbumSelected` is called with `"album-a"`.
- Docs:
  - `AGENTS.md` of `apps/desktop-media`, new part "Navigation" below "Automatable Actions": state in `use-desktop-navigation.ts`, pure transitions in `lib/navigation-*.ts`, one action per destination in `actions/navigation-actions.ts`, paths in `lib/navigation-path.ts`, new pages are added there and not in `App.tsx`. The same in short in `.cursor/rules/desktop-media.mdc`.
- Acceptance:
  - Check passes. `navigation-rules.spec.ts` and `navigation-rules-views.spec.ts` pass **unchanged**, also `sidebar-navigation`, `insights-section`, `folder-browsing`, `albums`, `people-module` and `folder-ai-summary` specs, and `test:e2e:ci-smoke`.
  - `App.tsx` is below 650 lines and has no `insights`, `documents`, `rotationReview` or `duplicateScan` state, ref or handler of its own. It stays above the 300-line limit: the rest is props and unrelated state, and P4 and P5 shrink it further.
  - By hand in `pnpm dev`: open the rotation review from a dashboard with rotated images and close it (back to the dashboard). Find similar from an album photo and close it (back to the album). No React warning in the console that was not there before.
- Parallel: no

### [x] P3.4 Keep the window on the app page

- Files: `electron/navigation-guard.ts` (create). `electron/window.ts` (change): call `installNavigationGuard(window.webContents, (url) => shell.openExternal(url))` before `loadRenderer(window)`.
- Tests:
  - `electron/navigation-guard.test.ts`, with a fake `webContents`:
    - `isAppPageUrl`: same page with and without hash and query, for `file:///C:/App%20Dir/dist-renderer/index.html` and `http://localhost:5174/`. False for `file:///C:/folders`, `http://localhost:5174/folders`, another port, another file next to `index.html`, `https://…`, `about:blank`, an invalid address, an empty current address.
    - `externalBrowserUrl`: `https` and `http` from both page types. Null for the own origin in dev, `file:`, `javascript:`, `data:`, `mailto:`, `ms-settings:`, an invalid address.
    - Handler: always `deny`, opens external once, opens nothing for an in-app path, a rejected `openExternal` does not throw. `will-navigate`: reload not prevented, others prevented and nothing opened.
  - `tests/e2e/external-links.spec.ts` (create): replace `shell.openExternal` through `electronApp.evaluate(({ shell }) => …)` with a recorder, so no browser opens (tested, works).
    1. Settings, "AI models & licenses", click the first license link: recorded once, `electronApp.windows()` has length 1.
    2. In the page, click an added `<a href="/folders">` and ctrl-click it: the address does not change, nothing is recorded, one window.
    3. `location.reload()` in the page: a marker on `window` is gone and the sidebar is visible again.
- Docs: `docs/PRODUCT-FEATURES/12-onboarding-and-help/03-ai-models-and-licenses.md` (UX notes) and `01-first-run-welcome.md` (Browser row): links open in the default browser, never in an app window. `docs/PRODUCT-FEATURES/13-platform-and-distribution/04-privacy-and-offline.md` (Business rules): the window shows only the app, web pages open in the default browser, with `electron/navigation-guard.ts` as the place.
- Acceptance: check, the new spec and `test:e2e:ci-smoke` pass. By hand:
  - `pnpm dev`: edit `index.html` or `vite.renderer.config.ts` to force a full page reload, the app reloads. View, Reload works. The Ollama link and a license link open the default browser.
  - Built app (`pnpm build`, `pnpm start`): the same links. Drop an image file on the window: nothing happens.
- Parallel: yes (no shared files with P3.1 to P3.3)

## Risks and edge cases

- **Tests that pin oddities.** R8, R17 and R25 look like bugs. They stay in this phase, so its diff is a pure move. P4 decides about them.
- **Actions outside React events.** After an `await` React still groups the updates of one synchronous call. Keep the state change and `setSidebarCollapsed` in one call.
- **Strict mode** runs transitions twice in development. They are pure, so nothing changes.
- **`useFolderImagesStream`** can switch to the dashboard late (R23). It gets the same setter as before.
- **P1 and P3 touch `App.tsx`.** Start from `dev` after the P1 merge.

## Deviations from the master plan

1. **P3.4 changes behaviour, and the plan's assumption is wrong.** It says existing links "still open in the browser". Today they open in a second Electron window, seen in the built app with a license link. The product docs promise the system browser. After P3.4 they open there.
2. **Step P3.0 added**: E2E for today's rules, before the code moves. Without it nothing compares old and new behaviour.
3. **P3.2 split** into P3.2a (pure transitions) and P3.2b (actions). Together they are too large for one commit.
4. Some names are in extra files (`navigation-state.ts`, `navigation-main-pane.ts`, `main-pane-actions.ts`, `folder-navigation-actions.ts`, `navigation-guard.ts`) to stay inside the file size limits.
5. **P3.4 also fixes `pnpm test:e2e`**, in its own commit. The command stopped before any test, because Playwright also loaded the Vitest files in `tests/e2e/fixtures/`. `playwright.config.ts` now has `testMatch: "**/*.spec.ts"`.
6. **R29, small improvement**: when a delete job finishes and none of its files is in the shown duplicates result, the result stays the same object. Before, it was rebuilt, and the filter and the delete marks in that view were lost.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

Round 1 (dbe8e2e..87def5c): no blocking findings. The old and new handlers gave the same result in 160,000 random steps. Nits: N1 the R29 improvement was not listed, N2 BR-6 did not say that web links need `target="_blank"`. Both fixed in the docs.

Not checked: a real browser opening, and a real file dropped on the window.
