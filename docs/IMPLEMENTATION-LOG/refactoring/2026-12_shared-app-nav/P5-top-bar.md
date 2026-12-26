# P5: Top bar and cleanup

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

The shared frame of `@emk/app-nav` already draws a bar above every page, but two CSS rules hide it (P4). This phase shows the bar, puts one title and the actions of each page into it, removes the title rows from the pages, and removes the code that the old sidebar left behind.

- **Branch**: `feat/shared-app-nav-p5` in the plan worktree. All steps commit there. Between the steps some pages show their title twice. That is expected inside the branch, and no pull request opens before all steps are done.
- **Read first**: `CLAUDE.md`, `apps/desktop-media/AGENTS.md`, `packages/media-viewer/AGENTS.md`, `packages/media-store/AGENTS.md`, `apps/desktop-media/node_modules/@emk/app-nav/README.md`.
- **Path names below**: `D/` is `apps/desktop-media/`, `R/` is `apps/desktop-media/src/renderer/`, `RC/` is `R/components/`, `MV/` is `packages/media-viewer/src/`, `E2E/` is `D/tests/e2e/`, `VIS/` is `D/tests/visual/`.
- **Decided by the user**: the bar shows the **name** of the selected folder with the full path in its tooltip. The AI status strip (counts, job status, Dashboard button) stays in a row below, with its large icons. Structure and functional logic stay. Clean UI with few labels: an obvious icon stands alone and has the size of its neighbours. No em dash in UI texts. Theme Graphite + blue, 8px corners, both dashboard layouts stay.
- **Auto-approved mode**: a step is committed without waiting for the user. "Captures" go into a **new** folder in the visual folder beside the worktree (`…/ai-media-library-shared-app-nav-visual/`), and the lead sends them. Never overwrite an older folder.
- **Both shared packages are released and cannot change.** A problem in them is a finding for the lead, not a step.
- **This repository is public**: no private names, paths or addresses in code, tests or docs.

**Check** for every step, in the worktree root: `pnpm typecheck && pnpm test`, then in `D/`: `pnpm build` and `pnpm test:e2e:ci-smoke`. Two tests of `native-face-real-image` fail locally without this work. There is no `lint` script.

**Never** run root `pnpm dev` (it stops the ports of other sessions), never run `E2E/face-detection-perf-diagnostic.spec.ts`, never start the installed app or use its profile. One Electron suite at a time.

## Design

### 1. What the frame gives

- `AppShell` draws `main > header` (48px high) with the button that shows the panel, one `<h1>` with `pageTitle`, and a slot at the right. The page follows below the header.
- `PageHeaderActions` puts its children into that slot with a React portal. **A page renders its actions in its own component tree.** So there is no registration, no effect and no state in the frame, and a progress event rerenders only the page that rerenders today (no React error 185). Outside of the frame, as in component tests, the children appear in place.
- `pageTitle` is a string that is calculated while `PanelWithPage` renders. It is not kept in state.
- The title is cut off first when the bar is narrow. The actions never shrink.

### 2. Title: `R/lib/page-title.ts`

```ts
export interface PageTitle { title: string; tooltip: string }
export function readPageTitle(
  navigation: DesktopNavigationState,
  context: { selectedFolder: string | null; albumTitle: string | null },
): PageTitle
```

It checks the views in **exactly the order of `DesktopAppMain`**. A comment in both files says so. "Name" is `folderDisplayName(path)`, see below. Section labels come from `UI_TEXT`.

| # | View | Title | Tooltip |
|---|---|---|---|
| 1 | Duplicates, scanning and result, from the tree or Insights | `Duplicate files: <name>`, with ` (with subfolders)` when recursive | path |
| 2 | Similar images | `Similar images` | path of the source file |
| 3 | Insights hub (`insightsHubOpen` with a sub-section) | label of the entry | same as the title |
| 4 | Rotation review (`imageEditSuggestions` with a scope) | `Wrongly rotated images: <name>` | path of the scope |
| 5 | Image edit suggestions | `Image edit suggestions` | selected folder, or the title |
| 6 | Dashboard, both layouts and its failed list, path = override or selected folder | `Folder analysis: <name>` | path |
| 7 | Invoices & Receipts | `Invoices & Receipts` | same |
| 8 | Album detail | album title | same |
| 9 | Smart album, also with an open place or year | title of the smart album | `Smart albums generated from dates, places, ratings, and AI metadata.` |
| 10 | Albums: list, empty list, create, detail with an unknown album | `Albums` | same |
| 11 | People, all four tabs | `People` | same |
| 12 | Settings | `Settings` | same |
| 13 | Folder: grid, list, search results, empty folder | name of the folder | path |
| 14 | No folder, also first start | `Folders` | same |

- Views 4 to 6 come before 7 to 12, because the pages of a section show only when `mainPaneViewMode` is neither `folderAiSummary` nor `imageEditSuggestions`. A dashboard without any path falls through to 13 and 14, as the page does.
- Search results keep the folder name: the strip below still belongs to the folder, and the search panel has its own heading and count.
- A tooltip equal to the title makes a cut-off title readable.
- **`folderDisplayName(path: string): string`** is new in `R/lib/library-root-labels.ts`: the last folder, or the full path for a drive, a share or `/`. It uses the private `readRootName` there.
- **`R/lib/smart-album-titles.ts`** (new): `SMART_ALBUM_TITLES: Record<SmartAlbumRootKind, string>` and `SMART_ALBUM_HINT`. Titles: `Country > Year > Area`, `Country > Area > City`, `AI countries`, `Best of Year`, `Best of Person / People`, `Best of People group`. The panel section and the albums page read them there.
- **`R/hooks/use-page-title.ts`** (new): `usePageTitle(navigation: DesktopNavigationState): PageTitle`. It selects two values from the store, `selectedFolder` and the title of `albums.find((a) => a.id === selectedAlbumId)`, and calls `readPageTitle`.
- **Tooltip**: the package has no property for it (package finding). `R/hooks/use-header-title-tooltip.ts` (new): `useHeaderTitleTooltip(tooltip: string): void`, a `useLayoutEffect` with the dependency `[tooltip]` that sets the `title` attribute of `main > header > h1`. It writes to the page only, never to state. React does not manage this attribute.

### 3. Actions: `RC/ui/page-actions.tsx`

- `PageActions({ children }: { children: ReactNode }): ReactElement` = `PageHeaderActions` around `<div className="flex shrink-0 items-center gap-1 whitespace-nowrap">`. It is the only file that imports `PageHeaderActions`.
- `RC/ui/close-view-button.tsx`: `CloseViewButton({ label, onClick }: { label: string; onClick: () => void }): ReactElement`, a `ghost` button of size `icon` with the lucide `X` at 16px, `aria-label` and `title` = label.
- `RC/ui/help-button.tsx`: new prop `size?: "icon" | "iconSm"`, default `"iconSm"`. In the bar it is `"icon"`, like its neighbours.
- **One rule for closing.** A view that lies on top of another page, and whose name is the title in the bar, closes with **X as the last button of the bar**. A detail inside a page keeps its left arrow in a page row with an `h2`.

| Page | In the bar, in this order | Stays in the page |
|---|---|---|
| Folder | search, filters, grid, list, TV broadcast (as today only when enabled, with a folder), More | status strip and "Filter: x/y", only with a folder or a filter count |
| Dashboard | "Updated … ago" (`text-xs text-muted-foreground`, hint in the tooltip), Refresh, X "Back to images" | tabs; in the failed list an `h2` "Folder AI failed files" and "Back to summary" |
| Rotation review | X "Close wrongly rotated images" | sticky row: "Include subfolders", summary, page switch |
| Image edit suggestions | X "Back to photos" | sticky row: summary |
| Duplicates | By folder, By file (off while scanning), X "Exit duplicates view" | a row with the warnings, only when there are some |
| Similar images | grid, list, X "Back" | row "Similarity level" |
| Insights hubs | nothing | library cards |
| Albums list | search, Create album | open search filters |
| Albums, empty library | nothing | the row with the name field and Create |
| Create album | nothing | the row with "Back to albums", the name field and Create |
| Album detail | filters, grid, list, X "Back to albums" | content |
| Smart album | filters, Randomize, refresh order, each under its condition of today | for an open place or "Best of (year)": row with the arrow "Back to smart albums" and an `h2` |
| People: People | help, Add person, Refresh | tabs, description line, content |
| People: Tagged faces | help, the actions of today (`headerActionsElement`), Refresh | same |
| People: Untagged faces | help, Run clustering, Refresh | same |
| People: People groups | help, Refresh | same |
| Documents | help, search (hidden in the sample mode, as today) | filters, table |
| Settings | Features overview, AI models & licenses | "Hide advanced settings" as the first line of the page |

**The dashboard decision.** The master plan left open what moves. All three move, for both layouts: the title, because one page has one title. Refresh and close, because the user expects them beside the title, as on every other page, and because the sticky bar of the page then holds only the tabs and gives about 60px back to the tables. The path moves into the tooltip. No function is lost.

**Settings**: with the checkbox the three controls need about 550px. That does not fit at 150% zoom (683px wide, with title and panel button), so the checkbox stays in the page.

**"Back to duplicate folders" goes away**: it does the same as the "By folder" button beside it.

### 4. Headings

- Exactly one `<h1>` per page, the one of the frame. The overlays `DatabaseStartupOverlay` and `LibraryOpenFailure` cover the whole window and keep theirs.
- `PageHeader` always draws an `<h2>`. Its prop `level` goes away.

### 5. Windows and layouts

- **1024px with the 320px panel**: 704px remain. **150% zoom at 1024 x 720**: 683 x 480 CSS px, the panel is a sheet, the bar also holds its button. All sets of the table fit there, only the title is cut off.
- **Panel hidden or floating**: the bar shows the button for the panel by itself. **Icons only**: nothing changes in the bar.
- **Library notices** stay the first thing in the page, below the bar. The dock stays at the bottom of the page.
- **Sticky rows in pages** start at the top of the page area below the bar. The `top-0` values stay.
- **Keyboard order** follows the page source: panel, bar button, page actions, page.

### 6. Popovers in the bar

- The header has no stacking context of its own. `z-40`, as today, puts a menu above sticky rows and the dock (`z-20`) and below dialogs (`z-50`). No portal is needed.
- The quick filters of an album open below their button, like those of a folder. The prop `placementClassName` of `QuickFiltersMenu` goes away with the fixed 48px position.
- `DesktopActionsMenu` gets `max-h-[calc(100svh-4rem)] overflow-y-auto`. `QuickFiltersMenu` gets both only in a low window (`[@media(max-height:640px)]:…`), because scrolling would cut off its drop-down lists.
- **`R/hooks/use-dismiss-popover.ts`** (new):

```ts
export function useDismissPopover(input: {
  open: boolean;
  /** Holds the button, which comes first, and the popover. */
  wrapRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}): void
```

  - Nothing is bound while `open` is false. `onClose` is read through a ref, so an inline function does not bind again.
  - `mousedown` outside of `wrapRef` closes.
  - The state belongs to the component in the bar (`DesktopMainToolbar`, `AlbumDetailActions`), so a menu closes when its page is left.
  - Escape: a `keydown` listener on `window` in the **capture** phase. Without its button on the page, or while `isDialogOpen()` (from `use-dialog-focus.ts`) it does nothing. When a `[role="listbox"]` is open inside `wrapRef`, it only calls `preventDefault()`: the list closes itself, and a floating panel stays. Otherwise it calls `preventDefault()` and `stopPropagation()`, closes, and focuses the first button in `wrapRef`.
  - It sets no state itself.
- AI search opens a panel inside the page and is not a popover. TV broadcast opens its dialog as today.

### 7. E2E locators

`mainPanel` stays `.main-panel`, the page **below** the bar. New in `E2E/fixtures/desktop-sidebar.ts`:

- `pageBar(page)` = `page.locator("main > header")`
- `pageTitle(page, name: string | RegExp)` = level 1 heading in `pageBar`, `exact` for a string. The `pageTitle` in `navigation-rules-helpers.ts` goes away.

Page-wide locators (`getByRole("button", { name: "More actions" })`, the `desktop-…-trigger` test ids, "Open AI search", "Grid view") keep working.

## Steps

### [x] P5.1a Show the bar with one title

- **Before any change**: run the capture suite on the unchanged branch (build first) into `p5-before`, and `VIS/capture-libraries.spec.ts` into `p5-before-libraries`. All capture specs one after another.
- Files:
  - `R/lib/page-title.ts`, `R/lib/smart-album-titles.ts`, `R/hooks/use-page-title.ts`, `R/hooks/use-header-title-tooltip.ts` (create): Design 2.
  - `R/lib/library-root-labels.ts` (change): export `folderDisplayName`.
  - `RC/app-frame/DesktopAppFrame.tsx` (change): `PanelWithPage` calls both hooks and passes `pageTitle` to `AppShell`.
  - `RC/DesktopAppMain.tsx` (change): only the comment about the order.
  - `RC/DesktopSidebarAlbumsSection.tsx`, `RC/DesktopAlbumsWorkspace.tsx` (change): read `SMART_ALBUM_TITLES`. `smartRootTitle` and `smartPlaceRootTitle` go away.
  - `R/styles.css` (change): remove the comment "Until P5 fills the header…" and both rules below it. The other rules of the `@layer utilities` block stay.
  - `E2E/fixtures/desktop-sidebar.ts`, `E2E/fixtures/navigation-rules-helpers.ts` (change): Design 7. `duplicatesTitle` = `/^Duplicate files: /` in the bar. `dashboardTitle(page, folderName: string)` = `Folder analysis: <folderName>` in the bar. It replaces "with/without subfolders": each call names the folder it expects, which tests more.
  - Specs that check a page title (change), from `mainPanel` or the page to `pageTitle`: `insights-section`, `navigation-rules`, `navigation-rules-views`, `albums`, `albums-reorder`, `people-module` (all tabs are "People", so check the active tab as well), `sidebar-navigation`, `library-profiles:90`, `folder-ai-summary`, `folder-dashboard-layout`, `geo-location-folder-ai-summary`, `video-speech-to-text`, `folder-browsing:42/53/193` (name in the bar, full path as `title` attribute).
  - `VIS/` specs and `visual-library-steps.ts`, `capture-helpers.ts`: the same replacement.
- Tests:
  - `page-title.test.ts`: every row of the table; duplicates while scanning and ready, recursive or not; dashboard with an override that differs from the selected folder; dashboard and suggestions over an open Albums section; dashboard without a path; a hub behind an open duplicates view; detail with an unknown album; Windows and POSIX paths, a drive (`D:\`), `/`, a trailing slash.
  - `library-root-labels.test.ts`: cases for `folderDisplayName`.
  - `use-header-title-tooltip.test.tsx`: sets, changes, and does not write again on a rerender with the same text.
  - `DesktopAppFrame.test.tsx`: one `h1` with title and tooltip; choosing another folder in the store changes both; album title; a progress change in the store (for example a job state) does not change the header element.
  - `shared-styles.test.ts`: `styles.css` contains no `main > header`.
- Docs: none.
- Acceptance: the check passes. By hand in the built app: bar on every page with the panel docked, hidden, floating and icons only; path in the tooltip.
- Risk: outside of the smoke list, a page-wide heading locator can find two elements until P5.2. A smoke spec that breaks for this reason is repaired here.
- Parallel: no

### [x] P5.1b Folder toolbar in the bar

- Files:
  - `RC/ui/page-actions.tsx`, `R/hooks/use-dismiss-popover.ts` (create): Design 3 and 6.
  - `RC/DesktopMainToolbar.tsx` (change): row 1 becomes `PageActions` without the path. The `header` becomes a `div` with only the strip and the filter count, and is not rendered without folder and count. Remove the class `panel-header` and the prop `selectedFolderLabel`, also in `DesktopAppMain.tsx` and `App.tsx`.
  - `R/hooks/use-main-pane-menus.ts` (change): two calls of `useDismissPopover` in place of the effect. Its return value stays.
  - `RC/DesktopActionsMenu.tsx`, `RC/QuickFiltersMenu.tsx` (change): height limits of Design 6. `placementClassName` stays until P5.2c.
  - `E2E/fixtures/navigation-rules-helpers.ts` (change): `emptyFoldersPage` without `.last()`, because the text is there once now.
  - `E2E/navigation-panel.spec.ts:197` clicks into the page at y 5: check that it still hits an empty place.
- Tests:
  - `use-dismiss-popover.test.tsx`: outside press, press inside, press on its own button, Escape with focus back, event is `defaultPrevented` and does not reach a bubble listener on `window`, open list box (first Escape does not close, second does), open dialog (nothing), closed popover binds nothing, changed `onClose` is used.
  - `DesktopMainToolbar.test.tsx` (create): actions without a folder, TV only with a folder and enabled, no strip row without folder and count, strip row with a folder, opening More closes the filters and the other way round.
- Docs: none (P5.4b).
- Captures: `p5-1`, compared with `p5-before` into `p5-1-diff`. The pictures of the folder view, menus and small window.
- Acceptance: the check passes, and E2E group 6 and `semantic-search`. By hand: both menus above the strip, the grid and the dock; Escape closes them and the floating panel stays; at 150% zoom in 1024 x 720 every action is visible and More scrolls to its last entry.
- Parallel: no

### [x] P5.2a Dashboard, both layouts

- Files:
  - `RC/ui/close-view-button.tsx` (create): Design 3.
  - `RC/folder-ai-summary/DashboardHeaderActions.tsx` (create): `DashboardHeaderActions({ updatedText, updatedHint, refreshing, onRefresh, onClose })` with `PageActions`, `RefreshButton` (`busy`) and `CloseViewButton`.
  - `RC/DesktopFolderAiSummaryView.tsx` (change): renders it once, above the two layouts.
  - `RC/folder-ai-summary/SummaryTitleBar.tsx` (change): props are only `heading: string | null`, `tabs?`, `barRef`. `heading` is an `h2`. `RC/folder-ai-summary-classic/ClassicTitleBar.tsx` (change): the same content in its look. In both, the element with `barRef` and `data-summary-title-bar` is **always mounted**, without padding and border when it is empty, because `useStickyBarMetrics` measures it.
  - `CompactFolderAiSummary.tsx`, `ClassicFolderAiSummary.tsx` (change): the new props.
  - `R/hooks/use-folder-ai-summary-view-model.ts` (change): `title` becomes `heading: string | null` (`folderAiSummaryFailedListTitle` in the failed list, otherwise `null`). `hasSubfolders` stays.
  - `R/lib/ui-text.ts` (change): remove `folderAiSummaryTitle`, `folderAiSummaryFolderTitle`, `folderAiSummaryTreeTitle` when unused. `folderAiSummaryTreeActionCta` is a button text and stays.
  - `E2E/folder-ai-summary.spec.ts` (change): `expectTitleBarCoversTable` measures `[data-summary-title-bar]`, without the heading and Refresh. "Back to images" and Refresh through `pageBar` here and in `insights-section`, `folder-dashboard-layout`, `geo-location-folder-ai-summary`, `video-speech-to-text`. Note: a card of the dashboard is also named "Wrongly rotated images".
- Tests: `DesktopFolderAiSummaryView.test.tsx`: both layouts show the same actions once, no title in the page, failed list with its `h2`, Refresh is busy while loading, Refresh in the failed list reloads that list, close calls `onBackToPhotos`. The comparison of both layouts stays.
- Docs: none.
- Captures: `p5-2a` with the dashboard pictures of both layouts, normal and small.
- Acceptance: the check passes, and E2E group 7. By hand: a wide table scrolls under the tabs without a gap, down and sideways, in both layouts.
- Parallel: no

### [x] P5.2b Views on top of a page

- Files:
  - `MV/image-edit-suggestions-header.tsx`, `image-edit-suggestions-view.tsx`, `image-edit-suggestions-types.ts` (change): remove `title`, `titleSuffix`, `folderPathLabel`, `headerExtra`, `onClose`, `closeAriaLabel`, `fallbackAction`, `onBackToPhotos` and the close icon. The sticky header keeps toggle, summary and page switch in one row and is not rendered when all three are missing.
  - `RC/DesktopMediaWorkspace.tsx` (change): `PageActions` with `CloseViewButton` for both views, with the handlers and labels of today. The suggestions now have a close button also without a folder. The file may not grow: put the two buttons in a small `RC/SuggestionViewActions.tsx` when needed.
  - `RC/duplicate-files/duplicate-files-header.tsx` (change): `DuplicateFilesHeader({ warnings, viewMode, onViewModeChange, onClose })` with `PageActions` and the row of warnings. `folderPath`, `recursive`, `backLabel` and `onBack` go away.
  - `desktop-duplicate-files-scanning-shell.tsx`, `desktop-duplicate-files-workspace.tsx` (change): the new props. `handlePrimaryBack` goes away, X always calls `onClose`. "By folder" already clears the folder filter, as the back button did, and must keep doing so.
  - `RC/similar-images/desktop-similar-images-workspace.tsx` (change): `PageActions` with `SimilarImagesViewModeToggle` and `CloseViewButton` "Back". The title row goes away.
  - `E2E/insights-section.spec.ts` (change): `clickDuplicateFlowBack` clicks "Exit duplicates view" in the bar. The path checks (47, 90) read the `title` attribute. `navigation-rules-views` (160 and the close helpers), `closeDuplicates`, `image-edit-suggestions-view.spec.ts` the same way.
- Tests: `MV/image-edit-suggestions-view.test.tsx` (create): row with toggle, summary and page switch; no header without them; no heading. `duplicate-files-header.test.tsx` (create): switch off while scanning, pressed state, warnings row only with warnings, X. `desktop-similar-images-workspace.test.tsx` (create, small): toggle and Back.
- Docs: none.
- Captures: `p5-2b` (rotation review, suggestions, duplicates while scanning, by folder, by file, similar images).
- Acceptance: the check passes, and E2E group 2 and `image-edit-suggestions-view`. By hand: from Insights and from the tree, X leads back to the same page as before.
- Parallel: no

### [x] P5.2c Albums

- Files:
  - `RC/DesktopAlbumsWorkspaceHeader.tsx` (change): `PageActions` for list, detail and smart album as in Design 3. In the page stay only the create row, the row of the empty library, and the row of an open place or year (arrow plus `PageHeader`). Otherwise it renders no row. Title and description lines go away. Split it in `RC/albums/AlbumsHeaderActions.tsx` (bar) and the page rows when it stays above 300 lines.
  - `RC/DesktopAlbumsWorkspace.tsx` (change): the effect for an outside press becomes `useDismissPopover`. No empty sticky row may remain. The file gets shorter.
  - `RC/QuickFiltersMenu.tsx` (change): remove `placementClassName`.
  - `E2E/albums.spec.ts`, `albums-reorder.spec.ts`, `navigation-rules.spec.ts` (95-111), `VIS/capture-content-screens.spec.ts`, `capture-screens.spec.ts` (change): "Back to albums", "Show album search", "Create album" through `pageBar`. In the create form "Back to albums" stays in the page.
- Tests: `DesktopAlbumsWorkspaceHeader.test.tsx` (create): one test per row of the table, with the filters and Randomize conditions for each kind of smart album, AI countries without filters. `DesktopAlbumsWorkspace.test.tsx`: stays green; add Escape in the filters of an album.
- Docs: none.
- Captures: `p5-2c` (list, empty, create, detail with open filters, all smart albums, open place and year).
- Acceptance: the check passes, and E2E group 6. By hand: the filters of an album open below their button with a docked and a hidden panel.
- Parallel: no

### [x] P5.2d People, Documents, Settings, Insights hubs

- Files:
  - `RC/ui/help-button.tsx` (change): prop `size`.
  - `RC/PeopleTagsListHeader.tsx`, `DesktopPeopleGroupsTab.tsx`, `DesktopFaceClusterGrid.tsx` (change): `PageActions`, and the description as `<p className="text-sm text-muted-foreground">`.
  - `MV/people-face-workspace.tsx` (change): remove `title`, `titleAccessory`, `headerActions`, `onRefresh`, `isRefreshing`, `refreshAriaLabel` and the two icons used only there. The description stays. `RC/DesktopPeopleWorkspace.tsx` (change): `PageActions` with help, `headerActionsElement` without wrapping, and `RefreshButton`.
  - `RC/documents/desktop-invoices-receipts-workspace.tsx`, `RC/DesktopSettingsSection.tsx`, `RC/insights/desktop-insight-library-pick-hub.tsx` (change): Design 3. The hub loses its prop `title` and its copy `libraryRootDisplayName`, and takes the names from `libraryRootLabels`.
  - `RC/ui/page-header.tsx` (change): always `h2`, without `level`. `onboarding/ai-models-reference-sheet.tsx` (change).
  - `MV/ui-classes.ts` (change): remove `pageTitleClass`.
  - Specs with a button that moved: `people-module`, `settings`, `product-welcome-first-launch`, `sidebar-navigation`, and `VIS/`.
- Tests: `page-header.test.tsx` (always level 2), `help-button` size, one test for each people header: actions, their disabled states, no heading level 1. Hub: two roots with the same name show their parent folder.
- Docs: none.
- Captures: `p5-2d` (all four people tabs, documents normal and sample, settings, the three hubs, normal and small).
- Acceptance: the check passes, and E2E groups 1 and 6. `git grep -nE "<h1|level=\{1\}" -- apps/desktop-media/src packages/media-viewer/src` finds only `DatabaseStartupOverlay`, `LibraryOpenFailure` and `tv-client/TvBroadcastApp`.
- Parallel: no

### [x] P5.3a Remove what the old sidebar left

- Files:
  - Delete `MV/main-app-sidebar.tsx`, `MV/main-app-sidebar.test.tsx` and its line in `MV/index.ts`; `R/lib/main-app-sidebar-active-section-id.ts` and its test.
  - Delete `packages/media-store/src/slices/sidebar.ts` and `sidebar.test.ts`. Remove the slice from `create-store.ts`, `index.ts` and `R/stores/desktop-store.tsx`, and the type `SidebarSection` from `types.ts`. Nothing reads `sidebarActiveSection`: confirm it with `git grep` first.
  - `RC/DesktopSidebarAlbumsSection.tsx:22` (change): the comment that names `MainAppSidebar`.
  - `R/lib/ui-text.ts` and props: remove what this phase left unused. `git grep` each key of the changed files.
- Tests: the deleted ones only. All others stay.
- Docs: `packages/media-viewer/AGENTS.md` (file list, and the sentence that page titles take their class from `ui-classes.ts`), `packages/media-store/AGENTS.md` (file list). The store has 12 slices today and **11** after this step, so the texts "11 slices" become right and stay.
- Acceptance: the check passes. `git grep -nE "MainAppSidebar|main-app-sidebar|SidebarSlice|sidebarActiveSection|SidebarSection|pageTitleClass|placementClassName|selectedFolderLabel"` finds only `docs/IMPLEMENTATION-LOG/` and the pages that P5.4b changes.
- Parallel: no

### [x] P5.3b Menus that open upwards

The menu of a photo and the group picker on the People page always open downwards and leave the window near its bottom (verified in the code). The placement function exists already.

- Files:
  - Move `R/lib/menu-placement.ts` and its test to `MV/menu-placement.ts`, exported in `MV/index.ts`. `RC/library-profiles/LibraryMenu.tsx` (change): import from `@emk/media-viewer`.
  - `MV/grid/media-item-actions-menu.tsx` (change): `updateMenuPosition` takes `top`, `bottom` and `maxHeight` from `placeMenuAtTrigger` and keeps its own `right`. Add `overflowY: "auto"`.
  - `RC/people-directory-group-cell.tsx` (change): `updatePopupPosition` uses `placeMenuAtTrigger` with width 256. The popup gets `maxHeight` and `overflow-y-auto`.
  - After the review: both pass the height of their largest content, so they open upwards only when it does not fit below. The library menu passes none and takes the larger side.
- Tests: `media-item-actions-menu.test.tsx`: button at the top (opens down) and at the bottom (opens up), height limit. `people-directory-group-cell.test.tsx` (create): the same two cases.
- Docs: none.
- Acceptance: the check passes, and E2E group 6 and `viewer`. By hand: the menu of a photo in the last row, also with its Albums list open, in grid and list. The menu of the libraries is unchanged.
- Parallel: no

### [x] P5.4a Pictures and E2E tests of the bar

- Files:
  - `E2E/top-bar.spec.ts` (create), added to `test:e2e:ci-smoke` in `D/package.json`:
    1. Folder: name in the bar, full path in its tooltip, status strip below, and every action present.
    2. Each entry of the panel, the dashboard and the duplicates view: exactly one `h1` in the whole page, with the expected title.
    3. Filters and More: Escape closes and the button has the focus; with a floating panel, the first Escape closes only the menu and the panel stays; a press outside closes.
    4. Drop-down list in the filters: the first Escape closes the list, the second the filters.
    5. 683 x 480: all actions are inside the window, the button for the panel is there, More scrolls to its last entry.
    6. Tab order: from the panel button to the first page action, then into the page.
    7. No `Maximum update depth` in the console while a folder scan runs and pages change.
  - `VIS/capture-screens.spec.ts` (change), new pictures: `120-bar-folder`, `121-bar-filters`, `122-bar-more`, `123-bar-dashboard`, `124-bar-album-filters`, each normal and `-small`; `125-bar-hidden`, `126-bar-floating`, `127-bar-icons`, `128-bar-long-name`. At 683 x 480: `129-bar-zoom150-folder`, `130-bar-zoom150-people`, `131-bar-zoom150-settings`. Take the next free numbers if one is used.
- Tests: the specs themselves.
- Docs: none.
- Captures: `p5-after` and `p5-after-libraries`, compared with `p5-before` and `p5-before-libraries` into `p5-after-diff` and `p5-after-libraries-diff`.
- Acceptance: the check passes. The implementer looks at every picture: no cut-off action, no doubled title, no overlap, icons of one size. The panel (left of x = 320) is unchanged. Every other difference is explained in the report or fixed.
- Parallel: no

### [x] P5.4b Documentation

- Files in `docs/PRODUCT-FEATURES/` (change). Write "top bar" for the bar, and describe title, tooltip and the actions of Design 3:
  - `01-…/01-library-roots-and-folder-tree.md` (372, 388, 389: deleted files and tests), `02-folder-media-browsing.md` (9, 102, 133, 165, 172, 179, 204, 281), `06-quick-filters.md` (32, 98, 101, 151, 179, 181, 206, and Escape), `README.md` (50, 72, 73, 77).
  - `03-…/04-image-edit-suggestions.md` (101, 112, 159, 176), `03-…/README.md`.
  - `04-people-and-faces/02` to `05`, where they name the header.
  - `05-search-and-discovery/01` (28, 107, 148), `02` (88, 129), `03`, `05-find-similar-images.md` (110), `README.md` (70, 71).
  - `06-albums/01-manual-albums.md` (87, 115 to 123, 129), `02-smart-albums.md` (92, 142, 161), `README.md`.
  - `07-documents/01` (148, 149, 171), `README.md` (63, 65).
  - `08-…/01-folder-ai-analysis-dashboard/` `README.md` (66, 116 to 118), `ux-screens.md` (10, 58 and "Title, Refresh, Close and the tabs stay in view"), `journeys.md` (10, 14 to 18, 90), `configuration.md` (44); `02-duplicate-files/journeys.md` (12, 23), `ux-screens.md` (9, 32, 33); `03-wrongly-rotated-images-review.md` (70); `04-failed-files-and-folder-status.md` (87, 130).
  - `10-sharing…/01-tv-broadcast.md` (27, 52, 73, 83, 100, 123, 160, 166), `README.md`; `11-settings…/01-settings-screen.md` (114).
  - `GLOSSARY.md`: new entry "Top bar". `JOURNEYS.md` (156).
  - Find the rest with `grep -rnE "toolbar|DesktopMainToolbar|MainAppSidebar|analysis summary|Duplicates in folder|Back to duplicate folders" docs/PRODUCT-FEATURES docs/END-USER-GUIDE`. "Analysis summary" also names the feature: change only what quotes the old title.
- `D/AGENTS.md` and `.cursor/rules/desktop-media.mdc` (change), the same rules in both:
  - The title of a page comes from `lib/page-title.ts`, in the order of `DesktopAppMain`. A page renders no `h1`. A new page adds its row there.
  - Actions of a page go into the bar with `PageActions`, rendered in the page itself. No effect sends a title or actions to the frame.
  - A view on top of another page closes with `CloseViewButton` as the last action. A detail inside a page has an arrow and `PageHeader` (`h2`).
  - A popover in the bar uses `useDismissPopover`.
  - The bar must fit at 683px. The title is cut off first.
  - The description of `PageHeader` and `HelpButton` in the list of primitives.
- **Not here**: `CLAUDE.md` and `.cursor/rules/project-rules.mdc`. The lead changes them after the user agrees, see below.
- Tests: none.
- Acceptance: no page names a deleted file or an old title. No em dash and no private names in new text.
- Parallel: yes, with P5.4a (docs only)

### [x] P5.4c Full E2E and the packaged app

- Files: only repairs. A repair of the app is its own commit.
- Full E2E after one `pnpm build`, one group after another. P4 finished with **163 passed, 0 failed** in these groups. P5.4c must not have fewer passes than that plus the new tests.

| Group | Specs in `E2E/` |
|---|---|
| 1a | app-launch, sidebar-navigation, folder-browsing, settings, external-links, product-welcome-first-launch |
| 1b | navigation-panel, top-bar |
| 2 | navigation-rules, navigation-rules-views, insights-section |
| 3 | library-profiles |
| 4 | library-profiles-ui |
| 5 | viewer, viewer-video, viewer-info-panel, viewer-face-tags-overlay-regression |
| 6 | albums, albums-reorder, people-module, quick-filters, folder-media-kind-filter, tv-broadcast |
| 7 | folder-ai-summary, folder-dashboard-layout, folder-status-checklist, geo-location-folder-ai-summary |
| 8 | metadata-scan-edited-file-reset, metadata-scan-file-churn, metadata-scan-manual-continuation, geolocation-metadata-scan, geocoder-download |
| 9 | photo-analysis-cancel, photo-analysis-downscale-settings, photo-analysis-readiness, photo-analysis-warmup-cancel, analysis-trigger, pipeline-orchestration, duplicate-files-pipeline-cancel |
| 10 | semantic-search, search-timing-diag, image-edit-suggestions-view, model-download-http, face-model-download-failure |
| 11 | face-detection-aux-models, face-detection-bundled-embedding, face-detection-yolo12s, face-pipeline-person-search, rotated-face-similarity, rotation-crop-face-detection, unconfirmed-face-search |
| 12 | video-face-detection, video-speech-to-text |

  A group that needs more than two minutes is split. P4 recorded no times per group, so write them into the commit body.
- Packaged app, which loads from `file://`. In `D/`, after the build: `pnpm exec electron-builder --dir --config electron-builder.yml --publish never -c.directories.output=<new folder in temp>`. Start it with `EMK_DESKTOP_USER_DATA_PATH=<new profile in temp>`. **Before the first click, check that the profile folder is being filled.** Points to check, each with a result in the report:
  - Bar on every page: title, tooltip, actions, X. Duplicates, rotation review and dashboard, opened from the tree and from Insights, close to the right page.
  - Layouts icons only, hidden and floating are kept after a restart, and the bar is right in each.
  - Library switch, notices below the bar.
  - Deep folder tree, right-click menu at the bottom of the window, photo menu in the last row.
  - 1024 x 720, the same at 150% zoom, and a window wider than 1920px.
  - Filters, More and TV dialog; Escape in each. Viewer and dialogs cover the bar.
  - `app.asar/node_modules` has no `@emk/app-nav`, `@emk/ui-kit` or `@radix-ui/react-dialog`.
  - Afterwards stop the processes you started, and remove package and profile.
- Tests: none new.
- Docs: none.
- Acceptance: every group passes, and every point of the list has a result.
- Parallel: no

## Proposed wording for the lead (after the user agrees)

Not part of any step.

- `CLAUDE.md`, section "Styling", new last item, and `.cursor/rules/project-rules.mdc`, section "Tailwind + Theming", the same item:

  > Every page has one title, in the shared top bar (`@emk/app-nav`). A page renders no `<h1>`: its title comes from `src/renderer/lib/page-title.ts`, and its actions go into the bar with `PageActions`. Rules: `apps/desktop-media/AGENTS.md` (Navigation).

- "11 slices" in both files is wrong today (12) and becomes right with P5.3a. No change.

## Risks and edge cases

- **React error 185**: no effect in this phase sets state. `useHeaderTitleTooltip` writes an attribute, `useDismissPopover` only binds listeners. `useStickyBarMetrics` stays as it is.
- **Order of the views**: a title that does not match the page is the most likely bug. `page-title.ts` and `DesktopAppMain` must change together.
- **Portal events**: React events of a button in the bar still reach the parents in the page's component tree. No parent has a click handler today. Do not add one.
- **Two pages at once**: the actions of every mounted page appear. Pages and people tabs are mounted one at a time today. Never keep a page mounted and hidden with `PageActions` in it.
- **Title attribute**: if the package renders the `h1` anew, the tooltip is missing until the next title. The unit test of the frame covers the normal case.
- **Escape**: the order is list box, popover, floating panel. A dialog has its own handling.
- **Sticky bar of the dashboard**: if it were unmounted without tabs, the measurement would never start and the table heads would lie at the wrong height.
- **Wide zoom**: `100svh` follows the zoom, so the menus stay inside the window.
- **Not touched**: `readSettingsLocked` in `D/electron/storage.ts` is a separate task. The OR / AND choice in the quick filters has no effect today and stays.

## Deviations from the master plan

1. **Steps cut differently.** P5.1 is two steps, P5.2 four, P5.3 two, P5.4 three. Each is one commit. No step waits for the user (auto-approved mode), so the preview of P5.1 is a set of pictures.
2. **The open point of the dashboard is decided** (Design 3): title, refresh, close and the "Updated" text move into the bar in both layouts. No function is lost.
3. **More than the duplicate `<h1>`s**: also the rows of similar images, rotation review and edit suggestions, which have headings at other levels. Otherwise they would show two titles.
4. **More cleanup**: the whole sidebar slice of the store, which nothing reads, and not only the sidebar component.
5. **New**: `E2E/top-bar.spec.ts`, the upward opening of two menus (open observation of P4), and the packaged app check.
6. **`CLAUDE.md` and `project-rules.mdc`** are not in P5.4. The wording is above.
7. **Behaviour changes that the user notices**:
   - The bar is always visible, 48px high, with one title in it.
   - The folder view shows the folder name. The path is only in the tooltip.
   - The dashboard is titled "Folder analysis: (name)". Its path line and the words "Folder tree analysis summary" go away.
   - Duplicates are titled "Duplicate files: (name)" in place of "Duplicates in folder".
   - Duplicates, similar images and albums close with an X at the right in place of an arrow at the left. "Back to photos" becomes an X too.
   - The arrow "Back to duplicate folders" goes away. "By folder" does the same. X always leaves the view.
   - Image edit suggestions can also be closed without a selected folder.
   - All four tabs of People have the title "People". The tab shows where the user is.
   - The description of smart albums moves into the tooltip. The line "Dynamic album generated from library metadata." goes away.
   - Escape closes the filters and More and returns the focus to the button.
   - The filters of an album open below their button, no longer in the corner of the window.
   - The hubs in Insights add the parent folder when two libraries have the same name, as the panel does.
   - The menu of a photo and the group picker open upwards when they do not fit below their button and there is more room above. The direction is chosen when they open, for their largest content, and stays while the page scrolls.
8. **Findings for the shared package**, not needed for this phase: the title has no property for a tooltip, and there is no place for a back button left of the title.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

No blocking findings, 3 nits and 1 plan remark. All fixed in the commit `P5.fix: Fix the review findings of the top bar`.

| # | Finding | Fix |
|---|---|---|
| N1 | An open menu of the bar outlived its page: it took one Escape on the next page and was open again on return | The state of the menus moved into the toolbar and the album bar, and the hook leaves the key alone without its button |
| N2 | No test closed the image edit suggestions | `SuggestionViewActions.test.tsx` and a case in `top-bar.spec.ts` |
| N3 | Old names of the dashboard in the documentation, and an old comment in `refresh-button.tsx` | Renamed to "Folder AI analysis dashboard" and the menu entry "Dashboard" |
| P1 | The photo menu and the group picker opened upwards in the whole lower half of the window | They open upwards only when they do not fit below, and keep their direction while open |
