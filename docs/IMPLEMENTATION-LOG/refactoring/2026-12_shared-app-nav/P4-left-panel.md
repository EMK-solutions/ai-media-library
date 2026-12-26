# P4: Left panel

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

This phase replaces the app's own sidebar with the shared panel of `@emk/app-nav` 0.1.1. The panel shows groups: **Library** (Folders with the folder tree, Albums, People), **Documents** (Invoices & Receipts), **Insights** (three pages). **Settings** and the library switcher stay at the bottom.

- **Branch**: `feat/shared-app-nav-p4` in the plan worktree. All steps commit there.
- **Read first**: `CLAUDE.md`, `apps/desktop-media/AGENTS.md`, `packages/media-viewer/AGENTS.md`, `packages/media-store/AGENTS.md`. The README of the package is in `apps/desktop-media/node_modules/@emk/app-nav/README.md` after P4.1.
- **Path names below**: `D/` is `apps/desktop-media/`, `R/` is `apps/desktop-media/src/renderer/`, `RC/` is `R/components/`, `MV/` is `packages/media-viewer/src/`.
- **Decided by the user**: 8px corners in the whole app; the groups above; theme "Graphite + blue"; structure and functional logic stay; a clean UI with few labels; no em dash in texts; large content icons keep their size; both dashboard layouts stay.
- **Auto-approved mode**: a step is committed without waiting for the user. Where a step says "Captures", the implementer writes the pictures into a **new** folder next to the older ones in the visual folder beside the worktree, and the lead sends them. Older folders are never overwritten.
- **Both packages are released and cannot change.** A problem in them is a finding for the lead, not a step.
- **This repository is public**: no private names, paths or addresses in code, tests or docs.
- **What P3 left**: `useDesktopNavigation` gives the state and stable actions, `lib/navigation-path.ts` maps pages to paths and back. The rules are named R1 to R30 in [P3-navigation-actions.md](./P3-navigation-actions.md).
- **What PD and PF left**: the theme tokens already have the names of the shared theme. `lib/design-tokens-guard.test.ts` forbids fixed colors, `outline-hidden`, `text-[13px]` and `bg-primary` outside `ui/button-class.ts`. The folder button in the tree has its status as a description, not in its name.
- **Separate libraries (pull requests 89 and 90) are in `dev`, but not in this branch.** They add the library switcher to the sidebar, notices above the page, and dialogs in `App.tsx`. P4.0 brings them in. `AGENTS.md` there says that this plan must keep `LibrarySwitcher`.

**Check** for every step, in the worktree root: `pnpm typecheck && pnpm test`, then in `D/`: `pnpm build` and `pnpm test:e2e:ci-smoke`. Two tests of `native-face-real-image` fail locally without this work. There is no `lint` script.

**Never** run root `pnpm dev` (it stops the ports of other sessions) and never run `tests/e2e/face-detection-perf-diagnostic.spec.ts`. One Electron suite at a time, in groups under two minutes (table in P4.6b).

## Design

### 1. Packages

- `pnpm` becomes **10.34.10** in `package.json` (`packageManager`) and in all four CI jobs. The two must match, or `pnpm/action-setup` stops.
- Why not 10.29.3: tested with both released files. 10.16.1 stores no checksum. 10.29.3 stores one only when the file is not yet in the machine's pnpm store. When an older pnpm put it there, 10.29.3 writes the lockfile **without** `integrity` and says nothing. 10.34.10 writes it in both cases.
- Tested on a copy of this workspace: adding both packages only adds lines to `pnpm-lock.yaml` (755). No existing line changes. New are the two packages, Radix parts, `class-variance-authority` and `lucide-react` 0.545.0 beside the app's 0.577.0. Two icon versions in one bundle are harmless.
- Both packages go into the **devDependencies** of `D/package.json`. Vite bundles the renderer, and electron-builder packs only `dependencies` into the app.
- Both are MIT, as this repository. The repository keeps no list of third-party licences, so nothing is added.

### 2. Styles (tested by compiling the real `styles.css` with the released packages)

`R/styles.css` starts with, in this order:

1. `@import "tailwindcss" source(none);`
2. `@import "@emk/ui-kit/theme.css";`
3. `@import "@emk/ui-kit/motion.css";` (brings `tw-animate-css`)
4. `@import "@emk/app-nav/styles.css";`

Removed: the app's own `@import "tw-animate-css"`, the `@custom-variant dark` line, and the first `@theme inline` block ("Shared tokens"), because the shared theme defines the same names. Kept: the three `@source` lines, the unlayered `:root` values (they win over the shared values, which are in a layer) and the second `@theme inline` block ("Desktop-only tokens").

**The global button rule must not reach the shared controls.** The shared buttons carry no common mark, so the rule excludes them by place. All three rules (`button`, `button:hover:not(:disabled)`, `button:disabled`) use this selector in place of `button`:

`button:where(:not([data-sidebar], [data-panel-opener], [data-sidebar="header"] *, [data-panel-opener] *))`

- `:where` keeps the weight of the rule as it is.
- Buttons of the app inside the panel (tree, albums, footer) keep the rule.
- The focus rule stays as it is. The shared controls switch it off with their own classes and draw a ring in the same blue.

**Active entry**: hover is gray and the active entry is blue, but the package uses one color for both. In `@layer utilities`:

`[data-sidebar="sidebar"] [data-sidebar="menu-button"][data-active="true"] { @apply bg-tint; }`

It also wins on hover.

**The header of the frame until P5** (added in P4.5). `AppShell` always renders a 48px `<header>` with an `<h1>`. The package has no option to leave it out, and every page still has its own title and toolbar. In `@layer utilities` (in `components` the class `flex` wins, tested):

- `div:has([data-panel-visible="true"]:not([data-peek="true"])) > main > header { display: none; }`
- `main > header > :not([data-panel-opener]) { display: none; }`

| Panel | What the header shows at the end of P4 |
|---|---|
| Docked, expanded or icons only | No header. The page starts at the top, as today |
| Hidden | A 48px bar with only the button that shows the panel, and its menu |
| Floating over the page | The same bar behind the panel. Its button is hidden while the panel shows |
| Narrow window (below 768 CSS px, only reachable by zooming in) | The same bar with the button that opens the sheet |

There are never two titles or two toolbars. P5 removes both rules and fills the bar. A comment above the rules says so.

### 3. Stored layout

New file `D/src/shared/navigation-panel-settings.ts`. It does not import the package, because the main process uses it too:

```ts
export interface NavigationPanelSettings {
  layout: "expanded" | "icon";
  visible: boolean;
  edgeReveal: boolean;
  floatOverPage: boolean;
  hideOnItemSelect: boolean;
}
export const DEFAULT_NAVIGATION_PANEL_SETTINGS: NavigationPanelSettings; // expanded, visible, the rest false
/** Takes each valid field. Without a stored object, a collapsed old sidebar becomes icons only. */
export function sanitizeNavigationPanelSettings(value: unknown, legacySidebarCollapsed?: unknown): NavigationPanelSettings;
export function sameNavigationPanelSettings(a: NavigationPanelSettings, b: NavigationPanelSettings): boolean;
```

- `AppSettings.navigationPanel: NavigationPanelSettings`. The fields equal `SidebarPreferences` of the package, so the values pass through without a mapping.
- Store: field `navigationPanel` and action `setNavigationPanel(next: NavigationPanelSettings): void` in `R/stores/desktop-slice.ts`. With equal values the action changes nothing, because the package may write values that are already stored.
- Saving: `useDesktopSettingsPersistence` compares with `sameNavigationPanelSettings`, **by value**. A broadcast puts a new object into the store, and a comparison by identity would save again. One change gives one save, so the counting in `lib/settings-echo-guard.ts` stays right.
- The package reads `initialPreferences` only once, when `AppShell` mounts. So `AppShell` mounts after the settings were read: `persistedSettingsHydrated || settingsReadFailed`. `settingsReadFailed: boolean` is a new store field that the `catch` of `useDesktopInitialization` sets. Before that the frame is a plain `h-screen bg-background` element (about 50ms).
- `writePreferences` is the store action itself. There is no effect that copies panel state into the store or back.
- The setting is shared by all libraries, as the old one. An older app version ignores the new key and starts with an expanded sidebar.

### 4. Entries

`R/lib/app-panel-profile.ts` builds the profile. It holds no React state.

| Section (`id`) | Destination (`id` = id of `NavigationDestination`) | Icon | Extra |
|---|---|---|---|
| Library (`library`) | Folders (`folders`) | `FolderOpen` | content: folder tree, unfolded at start. "Add library folder" with a plus as trailing action, only when there is at least one library folder |
| | Albums (`albums`) | `Images` | content: albums section, folded at start (the panel unfolds it while Albums is active). Trailing action "Create album" |
| | People (`people`) | `Users` | |
| Documents (`documents`) | Invoices & Receipts (`invoices-receipts`) | `FileText` | |
| Insights (`insights`) | Folder analysis status (`folder-analysis-status`) | `ChartColumn` | |
| | Wrongly rotated images (`wrongly-rotated-images`) | `RotateCw` | |
| | Duplicate files (`duplicate-files`) | `Copy` | |

- Labels come from `UI_TEXT`. Add `sectionLibrary: "Library"`. `href` always comes from `navigationPath`. All sections have `defaultExpanded: true`.
- No `sectionState`: which sections are unfolded is not stored, as today.
- `activePath` is `navigationPath(currentDestination(navigation))`. A smart album path is below `/albums`, so Albums is active.
- Brand: label "AI Media Library", `href` of Folders, `inApp: true`.
- `storagePrefix="ai-media-library"`, `panelWidth="20rem"`, `fullWidthPage`.
- **Settings is not a section.** Every section draws a heading, so "Settings" would stand there twice. It is a `NavItem` in `sidebarFooter`, which always stays at the bottom, also with a long tree and in icons only.

### 5. Clicks

- **`Link`**: `createAppPanelLink(openDestination)` returns the link component. It renders an `<a>` with `draggable={false}` and passes on `ref`, `className`, `aria-*` and all other attributes. `onClick` calls `preventDefault()`, then the given `onClick`, then `openDestination(parseNavigationPath(href))` when the path is known. `onAuxClick` calls `preventDefault()`. So a click with Ctrl or Shift opens the page in the app, and a middle click does nothing.
- The component must be the same in every render (`useMemo` on the stable `actions`), or React replaces every link and the focus is lost.
- **Choosing something in the content** (a folder, an album, a smart album, "All albums", "Dashboard" and "Find duplicates" of the folder menu) runs the action and then the function of `useAppPanelItemSelect()`. This closes a floating panel and returns icons only to the narrow bar. The arrows of the tree and the headers of the album groups do **not** call it. Scan and AI jobs of the folder menu do not call it either.
- **From the tree**, Dashboard and Find duplicates now make Folders active first, because the tree is visible beside every page. The toolbar and the subfolder links of the dashboard keep `openFolderDashboard`, where an Insights page stays open (R17).
- **Selection**: the tree marks the selected folder only while Folders is active, and the albums section marks an album only while Albums is active. Until now the content was not visible on other pages.

### 6. Things that would break in the panel

- **The panel is an unnamed Tailwind `group`.** The rows of `SidebarTree` use `group-hover:` without a name, so every "More" button would show at once. The rows get the name `tree-row`.
- **Dialogs inside the panel** lie below the progress dock and sticky titles, because the panel has its own stacking level (`z-10`). `SpeechMenuDownloadHost` is such a dialog, today inside `SidebarTree`. It moves to `App.tsx`.
- **Order of layers**: panel `z-10`, floating panel `z-30`, dialogs of the page `z-50`, menus of tree and libraries `z-[1000]` on `body`, overlays `z-[200]` and more. The progress dock has `z-30`, comes later in the page and would cover the bottom of a floating panel. It becomes `z-20`. Do **not** put `isolate`, `transform` or `filter` on the page element: dialogs without a portal would then lie below the panel.
- **Menus**: the package keeps a floating panel open while a menu with `role="menu"` and `data-state="open"` exists. `PopoverMenu` gets that attribute.
- **`useSidebar().state` is "collapsed" also for a floating panel that shows at full width** (tested). What depends on icons only uses the class prefix `group-data-[collapsible=icon]:`, not this value.

### 7. Files of the frame

`RC/app-frame/`:

```ts
// DesktopAppFrame.tsx
interface DesktopAppFrameProps {
  navigation: DesktopNavigationState;
  navigationActions: NavigationActions;
  folderActions: FolderPanelActions;
  pipeline: DesktopPipelineHandlers;
  children: ReactNode; // the page
}
// FoldersPanelContent.tsx
export interface FolderPanelActions {
  addLibraryFolder: () => Promise<void>;
  toggleExpand: (folderPath: string) => Promise<void>;
  openFolder: (folderPath: string) => Promise<void>;
  openDashboard: (folderPath: string) => void;
  findDuplicates: (folderPath: string, recursive: boolean) => void;
  removeLibraryFolder: (rootPath: string) => void;
}
export function FoldersPanelContent(props: { active: boolean; actions: FolderPanelActions; pipeline: DesktopPipelineHandlers }): ReactElement;
// AlbumsPanelContent.tsx
export function AlbumsPanelContent(props: { active: boolean; smartAlbumKind: SmartAlbumRootKind | null; actions: NavigationActions }): ReactElement;
// AppPanelFooter.tsx
export function AppPanelFooter(props: { settingsActive: boolean; onOpenSettings: () => void }): ReactElement;
// app-panel-link.tsx
export function createAppPanelLink(openDestination: (destination: NavigationDestination) => void): AppPanelLink;
```

`R/lib/app-panel-profile.ts`:

```ts
export function buildAppPanelProfile(input: {
  hasLibraryFolders: boolean;
  foldersContent: ReactNode;
  albumsContent: ReactNode;
  onAddLibraryFolder: () => void;
  onCreateAlbum: () => void;
}): AppPanelProfile;
export const SETTINGS_DESTINATION: AppPanelDestination;
```

The content components read the folder and album data from the store themselves, so `App.tsx` no longer subscribes to the folder status, which changes with every progress event.

## Steps

### [x] P4.0 Bring `dev` into the branch and take pictures of today

- Files: no edit. `git fetch origin`, then `git merge origin/dev` (tested: no conflicts), `pnpm install`, in `D/` `pnpm run rebuild:native`.
- Tests: none new.
- Captures: `pnpm run test:visual:capture` into `p4-before`, and `tests/visual/capture-libraries.spec.ts` with the same Playwright config into `p4-before-libraries`. Run the capture specs one after another, each under two minutes.
- Docs: none.
- Acceptance: the check passes. `LibrarySwitcher` is in the sidebar of the running app. Write the list of E2E specs that fail **before** this phase into the commit body of P4.6b: run the groups of P4.6b once now and note the result.
- Parallel: no

### [x] P4.1 New pnpm version and the two shared packages

- Files:
  - `package.json` (change): `packageManager: "pnpm@10.34.10"`.
  - The CI workflow in `.github/workflows/` (change): `version: 10.34.10` in all four jobs (type check and unit tests, Windows smoke, Linux package, Windows package).
  - `docs/desktop-wsl-linux-build.md` (change): both places that name `10.16.1`.
  - `docs/ARCHITECTURE/pnpm-workspace-standards.md` (change): lines 9 and 50, the same.
  - `D/package.json` (change): in `devDependencies`, `@emk/app-nav` = `https://github.com/EMK-solutions/shared-packages/releases/download/app-nav-v0.1.1/emk-app-nav-0.1.1.tgz` and `@emk/ui-kit` = `https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.1/emk-ui-kit-0.1.1.tgz`.
  - `pnpm-lock.yaml` (change): written by `pnpm install`.
- Tests: none new. `pnpm install --frozen-lockfile` passes after `node_modules` was removed.
- Docs: the two files above.
- Acceptance:
  - `git grep -n "10\.16\.1"` finds nothing outside `docs/IMPLEMENTATION-LOG/`.
  - Both tarball entries of the lockfile have `integrity: sha512-…`. When one is missing, run `pnpm install --lockfile-only --store-dir <new empty folder>` and check again.
  - `git diff --numstat pnpm-lock.yaml` shows no removed line.
  - The check passes, and the built app looks the same: nothing imports the packages yet.
- Parallel: no

### [x] P4.2 Shared styles, button rule and last corners

- Files:
  - `R/styles.css` (change): imports, removed blocks, the button selector and the active entry of Design 2. **Not** the two header rules, they come with P4.5. Correct the comment above `:root` when it speaks of P4.
  - `D/package.json` (change): remove `tw-animate-css`, which `@emk/ui-kit` brings. Then `pnpm install`.
  - Photo previews with 4px corners get `rounded-lg` in place of `rounded`: `RC/DesktopFolderAiFailedList.tsx`, `RC/DesktopMediaWorkspace.tsx` (three), `RC/similar-images/similar-images-results.tsx` (two). `AlbumSectionHeader` in `RC/DesktopSidebarAlbumsSection.tsx` gets `rounded-md`. Small parts inside a control (check box of the duplicate row, badge in the dock card, row of the metadata tree) and the round corners of the viewer controls stay.
- Tests:
  - `R/lib/shared-styles.test.ts` (create), reads `styles.css` as text: the four imports in the order of Design 2 and before any `@source`; no own `@custom-variant dark`; exactly one `@theme inline` block, with `--color-tint`; `:root` with the theme values is outside of a layer; each of the three button rules has the exclusion.
  - `theme-contrast.test.ts` and `design-tokens-guard.test.ts` pass unchanged.
- Docs: `D/AGENTS.md`, Styling: colors and radius names come from `@emk/ui-kit/theme.css`, the values from `:root` in `styles.css`; the button rule leaves out the shared panel.
- Captures: compare with `p4-before`. Only the photo previews may differ.
- Acceptance: the check passes. `dist-renderer/tv.html` still links one stylesheet without Tailwind output. The built CSS contains `.bg-sidebar`, `.w-\(--sidebar-width\)` and `.animate-in`. By hand: hover, disabled and focus look of the buttons in the toolbar, Settings and a dialog are as before.
- Parallel: no

### [x] P4.3 Panel layout in the app settings

No visible change. The old sidebar still uses `sidebarCollapsed`.

- Files:
  - `D/src/shared/navigation-panel-settings.ts` (create): Design 3.
  - `D/src/shared/ipc.ts` (change): `navigationPanel` in `AppSettings` and in the default settings, as a copy of the default object.
  - `D/electron/storage.ts` (change): `navigationPanel: sanitizeNavigationPanelSettings(parsed.navigationPanel, parsed.sidebarCollapsed)`. Reading does not write the file.
  - `R/stores/desktop-slice.ts` (change): `navigationPanel`, `setNavigationPanel`, `settingsReadFailed` (starts `false`).
  - `R/lib/apply-persisted-app-settings.ts` (change): sets `navigationPanel`.
  - `R/hooks/useDesktopIpcBindings.ts` (change): comparison by value, `navigationPanel` in the saved object, and `settingsReadFailed = true` in the `catch` of `getSettings`.
- Tests:
  - `navigation-panel-settings.test.ts` (create): `undefined`, `null`, an array and a string give the default; each field alone with a wrong type falls back and the others stay; unknown `layout`; unknown extra keys are dropped; old `true` without a stored object gives `icon`; old `true` **with** a stored object is ignored; old value of a wrong type; two calls return different objects; equality for equal values, and a difference in each field.
  - `electron/storage.test.ts`: a file with only `sidebarCollapsed: true`, twice read, not written; a file with both keys; save and read back a complete own choice.
  - `R/stores/desktop-slice-navigation-panel.test.ts` (create): `setNavigationPanel` with equal values keeps the same state object and does not call subscribers.
  - `R/hooks/useDesktopIpcBindings.test.tsx` (extend, for `useDesktopSettingsPersistence` together with `useDesktopSettingsSyncFromMain`): a change saves once with all five values; the broadcast of that save causes no second save; equal values save nothing.
  - `R/lib/navigation-panel-defaults.test.ts`: the default equals `DEFAULT_SIDEBAR_PREFERENCES` of the package, and the type is assignable in both directions.
- Docs: none.
- Acceptance: the check passes. The settings file of a test profile has `navigationPanel` after the first change of any setting.
- Parallel: no

### [x] P4.4a Make the folder tree and the menus fit into the panel

Works in the old sidebar and stays usable there.

- Files:
  - `R/lib/library-root-labels.ts` (create): `libraryRootLabels(roots: readonly string[]): Map<string, string>`. The label is the last folder of the path. A path with a backslash or a drive letter uses `path.win32` rules, others `path.posix` rules; write the split by hand when the renderer cannot import `path`. When two roots have the same label, compared without case, both get the parent in brackets, for example `Photos (Archive)`. When that is equal too, both show the full path. A drive (`D:\`), `/` and the root of a network share show the full path without a separator at the end.
  - `RC/SidebarTree.tsx` (change):
    - `TreeNode` gets `fullLabel?: string`. For a library folder the visible text is the short label, while `title` and `aria-label` are the full path. For other folders all three stay the name.
    - `group` becomes `group/tree-row`, and the four `group-…` classes get `/tree-row`.
    - It no longer renders `SpeechMenuDownloadHost`.
  - `R/App.tsx` (change): renders `<SpeechMenuDownloadHost />` beside `RemoveFolderDialog`.
  - `RC/popover-menu.tsx` (change): `data-state="open"` on the menu element.
  - `R/lib/menu-placement.ts` (create): `placeMenuAtTrigger(input: { trigger: { top: number; bottom: number; left: number }; viewport: { width: number; height: number }; menuWidth: number }): { left: number; maxHeight: number; top?: number; bottom?: number }`. Same gap (4) and edge (8) as today. Below the trigger when the room below is at least the room above, otherwise above it, with `bottom` in place of `top`.
  - `RC/library-profiles/LibraryMenu.tsx` (change): uses it in place of `positionBelow`.
- Tests:
  - `library-root-labels.test.ts`: Windows and POSIX path; a separator at the end; two equal names with different parents; the same with different case; three of which two are equal; equal names **and** parents on two drives; `D:\`, `/`, `\\server\share` and `\\server\share\Photos`; no roots. All pass on Linux.
  - `SidebarTree.menu.test.tsx`: a library folder shows the short name, and its button is found by the full path and has it as tooltip; the description with the status is unchanged; no class `group` without a name in a row.
  - `menu-placement.test.ts`: top row, bottom row, middle, right edge, a window lower than the menu.
  - `LibrarySwitcher.test.tsx`: the menu opens above a trigger at the bottom of the window.
  - `speech-menu-download-host.test.tsx` stays green.
- Docs: `docs/PRODUCT-FEATURES/01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md`: the UX note about full paths and the limitation "there is no option to show just the folder name".
- Acceptance: the check passes. The E2E tests that find a library folder by its full path pass unchanged. By hand: the "More" button shows only in the row below the pointer, also with a long name; right-click, submenus and "Find duplicates" work.
- Parallel: no

### [x] P4.4b Actions of the tree and the albums section

- Files:
  - `R/actions/folder-navigation-actions.ts` (change): two new actions. `openDashboardFromTree(folderPath: string): void` applies `showPrimarySection(state, "folders")`, then does the same as `openFolderDashboard`. `findDuplicatesFromTree(folderPath: string, recursive: boolean): Promise<void>` applies `showPrimarySection(state, "folders")`, then `checkDuplicateFiles({ folderPath, recursive, fromInsights: false })`. `deps` gets `checkDuplicateFiles: MainPaneActions["checkDuplicateFiles"]`. `openFolderDashboard` stays.
  - `R/App.tsx` (change): the tree uses the two new actions. Toolbar and dashboard keep `openFolderDashboard`.
  - `RC/DesktopSidebarAlbumsSection.tsx` (change): `toggleSection` calls `onShowAlbumList` outside of the state updater (R15). New prop `showSelection?: boolean` (default `true`): with `false` no album and no smart album is marked.
- Tests:
  - `folder-navigation-actions.test.ts`: from People, from an Insights page, from an open smart album and from open duplicates, both actions make Folders active, close the page in front and clear the "from Insights" mark. A dashboard opened this way closes to the grid, not to the hub. `openFolderDashboard` still keeps an Insights page. A refused duplicate request leaves Folders open.
  - `DesktopSidebarAlbumsSection.test.tsx`: one click on "ALL ALBUMS" calls `onShowAlbumList` once in `StrictMode`; the second click folds and does not call it; `showSelection={false}`.
  - `navigation-rules-views.spec.ts`, test of R2, R17 and R26: Dashboard from the tree now closes open duplicates. Change the expectation: the dashboard shows at once.
- Docs: none.
- Acceptance: the check passes, and `navigation-rules.spec.ts` and `navigation-rules-views.spec.ts` pass.
- Parallel: no

### [x] P4.4c Parts of the panel

New files only. Nothing uses them in the app yet.

- Files:
  - `R/lib/app-panel-profile.ts` (create): Design 4 and 7. `R/lib/ui-text.ts` (change): `sectionLibrary`.
  - `RC/app-frame/app-panel-link.tsx` (create): Design 5.
  - `RC/app-frame/FoldersPanelContent.tsx` (create): wraps `DesktopFoldersSidebarPanel` in `px-2`, reads its six values from the store, passes `selectedFolder` only when `active`, and calls the item function after `openFolder`, `openDashboard` and `findDuplicates`.
  - `RC/app-frame/AlbumsPanelContent.tsx` (create): the same for `DesktopSidebarAlbumsSection`, with `showSelection={active}`.
  - `RC/app-frame/AppPanelFooter.tsx` (create): a `<nav aria-label="App">` that fills the free width, with `SidebarMenu` (from `@emk/app-nav/ui/sidebar`) and `NavItem` for `SETTINGS_DESTINATION`; beside it `LibrarySwitcher`. In icons only the footer is a column, so the free width applies only outside of it (`group-data-[collapsible=icon]:flex-none`).
  - `RC/library-profiles/LibrarySwitcher.tsx` (change): new prop `placement?: "header" | "footer"` (default `"header"`, today's look). In `"footer"`:
    - The icon has the size of the icons beside it: `size-4`, and `size-6` in icons only.
    - With several libraries the name is cut off with an ellipsis and takes at most half of the row.
    - In icons only the name stands below the icon and the arrow is hidden, through `group-data-[collapsible=icon]:` classes. `collapsed` has no effect.
- Tests (jsdom has no `matchMedia`, so each file that renders `AppShell` sets a stub that reports a wide window):
  - `app-panel-profile.test.ts`: order and labels of sections and entries; every `href` gives back the id through `parseNavigationPath`; every page of `NavigationDestination` except the smart albums is either in the profile or `SETTINGS_DESTINATION`; every entry has an icon; "Add library folder" only with a library folder; Folders is unfolded and Albums folded at start.
  - `app-panel-link.test.tsx`: click, click with Ctrl and with Shift, Enter, middle click; the default is always prevented; the given `onClick` runs before the action; an unknown path runs no action; `ref`, `className` and `aria-current` arrive at the `<a>`.
  - `FoldersPanelContent.test.tsx`, `AlbumsPanelContent.test.tsx`, inside `AppShell`: with a floating panel, choosing a folder, an album, a smart album and "ALL ALBUMS" hides it; the arrow of a folder and the header "RECENT" do not; no selection when not active; the button "Add library folder" without library folders.
  - `AppPanelFooter.test.tsx`: Settings is a link named "Settings", active on `/settings`; the library button is there with one and with several libraries.
  - `LibrarySwitcher.test.tsx`: the `"footer"` variant with one and with two libraries. The tests for `"header"` stay.
- Docs: none.
- Acceptance: the check passes. No file is over the limits of `CLAUDE.md`.
- Parallel: no

### [x] P4.5 Use the shared frame

- Files:
  - `RC/app-frame/DesktopAppFrame.tsx` (create): Design 3, 4 and 7. Before the settings are read it renders only the plain background, not the page.
  - `R/App.tsx` (change): `DesktopAppFrame` with `DesktopAppMain` as its page replaces the grid `div` and `DesktopAppSidebar`. The dialogs, `MediaSwiperViewer`, the welcome layer, `SpeechMenuDownloadHost` and `DatabaseStartupOverlay` become siblings of the frame in a fragment, in today's order. Remove the store values that only the sidebar used. `libraryRoots` and `selectedFolder` stay, because the page needs them. `folderActions` is a `useMemo` over `folderTree` and `folderNavigation`. The file gets shorter.
  - `RC/DesktopAppMain.tsx` (change): `<main …>` becomes `<div className="main-panel relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">`. `LibraryNotices` stays its first child.
  - `RC/DesktopProgressDock.tsx` (change): `z-30` becomes `z-20` in both places.
  - `R/styles.css` (change): the two header rules of Design 2 with the comment that P5 removes them.
  - `D/tests/e2e/fixtures/desktop-sidebar.ts` (change): the one place for locators of the panel.
    - `mainDesktopSidebar(page)` = `page.locator('[data-sidebar="sidebar"]')`.
    - `mainPanel(page)` = `page.locator(".main-panel")`.
    - `sidebarButton(page, name)` finds a link **or** a button of the panel with exactly this name. Entries are links now, tree rows and toggles are buttons.
    - `setSidebarLayout(page, "Expanded" | "Icons only")` uses the menu "Sidebar display".
    - `hideSidebar(page)` clicks "Toggle sidebar" in `[data-sidebar="header"]`. It only hides in the expanded layout, in icons only the button widens the panel. `showSidebar(page)` clicks it in `main > header`. While the panel is hidden, both buttons are in the page, so a query without a place finds two.
    - `clickSidebarLibraryRoot` loses its "Expand" branch.
  - `navigation-rules-helpers.ts`, `library-ui-helpers.ts`, `dashboard-layout.ts`, `folder-status.ts`, `e2e-photos-library.ts` in `fixtures/` (change): take these locators from there. Remove the copies and `toggleSidebarButton`.
  - All specs of `test:e2e:ci-smoke` (change): `main.main-panel` becomes `.main-panel` (or `mainPanel`), `getByRole("complementary")` becomes the panel, clicks on the headers "Insights" and "Documents" before their rows go away, Collapse and Expand become the layout helpers. Rewrite `sidebar-navigation.spec.ts`: each entry opens its page; Documents needs one click; icons only is 72px wide and shows the icons of all entries, Settings and the library button; "Toggle sidebar" hides and shows the panel.
- Tests:
  - `DesktopAppFrame.test.tsx` (create, `matchMedia` stub): no panel and no page before the settings are read; both after reading, and also after a failed read; starts with the stored layout; a click on "Toggle sidebar" changes `navigationPanel` in the store once; every entry calls its action; the entry of the open page has `aria-current="page"`, also for a smart album, an Insights page with a dashboard on top, and Settings; a new render of the parent keeps the same `<a>` elements.
  - `DesktopAppMain` tests that look for the role `main` render it without the frame. Change them to the class.
- Docs: none here, see P4.7 and P4.8.
- Acceptance:
  - The check passes.
  - By hand, with the **built** app: right-click menu of a deep folder with the panel scrolled sideways and down; "Add library folder" and "Create album" on hover and with Tab; Settings always visible with a long tree; the library menu opens upwards and is complete at 1024 x 720; the viewer and every dialog cover the panel; the download question of "Speech to text" in the folder menu covers the dock; a floating panel lies above the dock; Escape in the library menu closes only the menu; a click with Ctrl or the middle button on an entry opens no window.
  - Keyboard: Tab through the panel, Enter opens an entry, `Ctrl+B` hides and shows an expanded panel and widens and narrows icons only, and the focus mark is visible on each control.
  - No error in the console during a folder scan with the panel open, folded, floating and hidden (React error 185).
- Parallel: no

### [x] P4.6a Capture suite and pictures

- Files: `D/tests/visual/capture-helpers.ts`, `capture-screens.spec.ts`, `capture-content-screens.spec.ts`, `capture-more-screens.spec.ts`, `capture-dialogs.spec.ts`, `capture-libraries.spec.ts` (change): the same replacements as in P4.5. `capture-states`, `capture-viewer` and `capture-remove-folder` take their locators from the helpers; run them and fix what is left. Names of the existing pictures stay. "Collapsed" pictures use icons only, and `capture-libraries.spec.ts` waits for `navigationPanel.layout` in place of `sidebarCollapsed`.
- New pictures in `capture-screens.spec.ts`, normal and small window: `110-panel-tree` (library folders with short names, a deep tree, one row hovered), `111-panel-albums`, `112-panel-icons`, `113-panel-hidden`, `114-panel-floating`, `115-panel-display-menu`, `116-panel-insights`. One picture `117-frame-2560` at 2560 x 1200. In `capture-libraries.spec.ts`: the open library menu in both layouts.
- Tests: the suite itself.
- Docs: none.
- Captures: `p4-6` and `p4-6-libraries`, compared with `p4-before` and `p4-before-libraries` into `p4-6-diff` and `p4-6-libraries-diff`.
- Acceptance: with a docked, expanded panel the pictures differ **only left of x = 320**. Every other difference is explained in the report or fixed. In `117-frame-2560` the grid uses the full width. The implementer looks at each new picture for overlaps, cut-off text, two titles and unreadable colors.
- Parallel: no

### [x] P4.6b The other E2E specs and the full run

- Files:
  - `D/tests/e2e/navigation-panel.spec.ts` (create), with the fixture of `library-profiles.spec.ts`, which starts the app again with the same data: icons only, a hidden panel, floating and "Close on item click" are each kept after a new start; a settings file with only `sidebarCollapsed: true` starts in icons only; Folders in icons only widens the panel, and choosing a folder narrows it again; a floating panel hides after choosing a folder and stays while the folder menu is open; `Ctrl+B` hides and shows an expanded panel, and that is kept too.
  - `navigation-rules.spec.ts` and `navigation-rules-views.spec.ts` (change):
    - The tests of R4, R5, R6 and R8 go away with the old sidebar. In their place: a second click on an entry keeps the page; the arrow of Folders and of Albums folds only the content; Documents and Insights pages open with one click.
    - R3, R11, R13, R16, R18, R20 and R27 stay, without the clicks on section headers.
    - R17: keep the test of the subfolder link without its Collapse and Expand part. R26: closing duplicates that were started in the tree shows the Folders page.
  - The other files that use the old locators (change): `albums-reorder` (also `document.querySelector`), `albums`, `folder-ai-summary`, `metadata-scan-file-churn`, `people-module`, `photo-analysis-cancel`, `photo-analysis-downscale-settings`, `rotated-face-similarity`, `tv-broadcast`, `video-speech-to-text`, and `tests/e2e-real/real-speech-to-text.spec.ts` (change only, it needs a real model). Find leftovers with `grep -rnE "complementary|main\.main-panel|84px|\"(Collapse|Expand)\"" D/tests`.
  - **Trap**: `getByRole("button", { name: "Albums" })` without `exact` now finds the arrow "Expand Albums" and only unfolds. Use `sidebarButton` for every entry.
  - `getByRole("navigation").getByText("Settings", { exact: true })` keeps working, because the footer has its own `nav`.
- Tests: the full suite in these groups, one after another, after one `pnpm build`. A group that needs more than two minutes is split.

| Group | Specs in `tests/e2e/` |
|---|---|
| 1 | app-launch, sidebar-navigation, navigation-panel, folder-browsing, settings, external-links, product-welcome-first-launch |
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

- Docs: none.
- Acceptance: the check passes. No spec fails that passed in P4.0. Specs that failed in P4.0 only because of an outdated selector are repaired. The commit body lists what still fails and why. Add `navigation-panel.spec.ts` to `test:e2e:ci-smoke`.
- Parallel: no

### [x] P4.7 Remove the old sidebar

- Files:
  - Delete `RC/DesktopAppSidebar.tsx`, `RC/insights/desktop-sidebar-insights-section.tsx`, `RC/documents/desktop-sidebar-documents-section.tsx`. They have no tests of their own.
  - `R/types/app-types.ts`, `R/types/navigation-types.ts`, `R/lib/navigation-state.ts`: remove `ExpandedSidebarSectionId`, `expandedSidebarSection`, `unfoldSidebarSection`, `toggleSidebarSectionFold`, `unfoldActiveSidebarSection`.
  - `R/actions/navigation-actions.ts`: remove `toggleSidebarSection` and `revealSidebarSection` with its calls. `R/hooks/use-desktop-navigation.ts`: remove the effect of R7 and its reads.
  - `sidebarCollapsed`: remove it from `AppSettings`, the defaults, `storage.ts` (the raw value is still read for the migration), `apply-persisted-app-settings.ts`, `useDesktopIpcBindings.ts` and `packages/media-store/src/slices/sidebar.ts` with its two actions. `sidebarActiveSection` in the slice stays.
  - `RC/library-profiles/LibrarySwitcher.tsx`: only the footer variant stays, so `collapsed` and `placement` go away. `RC/SidebarTree.tsx` and `RC/DesktopSidebarAlbumsSection.tsx`: remove `collapsed`, which is always `false`.
  - `R/lib/ui-text.ts`: remove `collapse` and `expand` when nothing uses them.
  - **Leave** `MainAppSidebar` in `MV/` and `R/lib/main-app-sidebar-active-section-id.ts` with their tests. P5.3 removes them.
- Tests: remove the cases of R4 to R9 in `navigation-state.test.ts`, `navigation-actions.test.ts` and `use-desktop-navigation.test.tsx`; all others stay. `storage-library-roots.test.ts` uses `sidebarCollapsed` as an example of a shared setting: use `hideAdvancedSettings` there. `sidebar.test.ts` of the store keeps the case of the remaining field. `storage.test.ts`: a saved file no longer has `sidebarCollapsed`, and the migration test still passes.
- Docs: `D/AGENTS.md` and `.cursor/rules/desktop-media.mdc`:
  - Navigation: the frame is in `components/app-frame/`, a new page also gets an entry in `lib/app-panel-profile.ts`, choosing an item in the panel content calls `useAppPanelItemSelect()`, groups in the content need a name, no dialog is rendered inside the panel, the panel layout is `navigationPanel` in the settings.
  - Remove the rule about the sidebar expansion in one call and the sentence that this plan must keep `LibrarySwitcher`. In its place: the switcher is in the footer of the panel.
  - `CLAUDE.md` and `.cursor/rules/project-rules.mdc` (Styling): color and radius names and the dark variant come from `@emk/ui-kit/theme.css`, the values from `:root` in `styles.css`. The same for the sentence in `desktop-media.mdc`.
  - `packages/media-store/AGENTS.md`: the line about `sidebar.ts`. `CLAUDE.md`: the project uses `@emk/app-nav` and `@emk/ui-kit`, installed by address.
- Acceptance: the check passes. `git grep -nE "sidebarCollapsed|expandedSidebarSection|ExpandedSidebarSectionId|DesktopAppSidebar"` finds only the migration, its tests and `docs/IMPLEMENTATION-LOG/`. Groups 1 to 4 of the E2E table pass. The pictures `03`, `09` and `110` to `112` equal those of P4.6a.
- Parallel: no

### [x] P4.8 Product docs and the packaged app

- Files (docs only, change):
  - `docs/PRODUCT-FEATURES/01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md`: the panel and its groups, "Add library folder" on hover, short names, the row "Collapsed sidebar" of the state table, the list of source files and tests.
  - `docs/PRODUCT-FEATURES/README.md` (navigation map), `JOURNEYS.md` and `GLOSSARY.md`: Library group, one click for Documents and Insights pages, Settings and libraries at the bottom.
  - `docs/PRODUCT-FEATURES/11-settings-and-configuration/05-libraries.md` and `docs/END-USER-GUIDE/overview.md`: the library button is at the bottom of the panel.
  - The page of the settings screen: the layout of the panel (expanded, icons only, hidden, floating, close on click, left-edge button) is kept over a restart.
  - The other pages that name the sidebar stay for P5.4. Only a sentence that is wrong now is corrected.
- Tests: none new.
- Verification with the packaged app, which loads from `file://`: build an unpacked package with electron-builder (`--dir`, `--publish never`, output outside of the worktree) and start it with a new test profile in the temp folder. Never use the profile of the installed app.
  - Change the layout to icons only, quit, start: icons only. The same for hidden and floating.
  - Switch the library: the layout stays, and the switcher shows the name.
  - A tree of at least eight levels; the right-click menu at the bottom of the window; 1024 x 720; 150% zoom at 1024 x 720 (the panel is a sheet then, with the bar and its button); wider than 1920px; viewer and dialogs.
  - The package holds no `@emk/app-nav`, `@emk/ui-kit` or `@radix-ui/react-dialog` in `app.asar/node_modules`, and its size has not grown by more than 2 MB.
- Acceptance: the check passes. The list above is in the report with a result for each point. Remove the package and the profile afterwards.
- Parallel: no

## Risks and edge cases

- **The pnpm store can hide a missing checksum** (Design 1). CI does not notice it: `--frozen-lockfile` accepts an entry without `integrity`. Check the lockfile by eye.
- **A long tree pushes Albums, People, Documents and Insights down**, because the tree stays unfolded on every page. The arrow at Folders folds it. Settings and the libraries stay visible. Not stored, as decided in the master plan.
- **Sideways scrolling** moves the whole panel, as today. Short names make it rare. The "More" button sticks to the right edge (tested).
- **Folded content is removed** from the page: the search text and the open groups of the albums section are lost, as today. The unfolded folders are in the store and stay.
- **`AppShell` mounts once.** Do not give it a `key`, and do not make the frame depend on the library list or on the database state, or the page loses its state.
- **No effect may write panel or navigation state** on every render or progress event (React error 185). This phase adds no effect.
- **The quick filters of an album** are `fixed` at 48px from the top. With a hidden panel the bar moves the page down by 48px, so the menu lies over the row with its button. It stays usable, and P5 puts this toolbar into the bar. Do not change it here.
- **Narrow window**: the smallest window is 1024px wide, but zoom makes it narrower in CSS pixels. The sheet lies on `z-50` with its own dark layer. The tree inside a sheet starts from its default state each time it opens.
- **Wide window**: `fullWidthPage` keeps the page as wide as today. Without it the grid stops at 1920px.
- **Dark only**: `<html class="dark">` stays. The light values of the shared theme are never used.
- **No content security policy** is set in the app, so the panel's inline width style works. A later policy has to allow inline styles.
- **Names of entries for tests and screen readers**: entries are links now. Space no longer opens them, Enter does.
- **`P4.5` and `P4.6b` belong together**: between them, specs outside of the smoke list can fail. Do not open the pull request before P4.6b.

## Deviations from the master plan

1. **P4.0 added**: `dev` has the separate libraries (pull requests 89 and 90), which this branch lacks and which put UI into the sidebar. Merging first avoids a conflict in `App.tsx` and in the sidebar later.
2. **pnpm 10.34.10 in place of "10.29.3 or later"**: 10.29.3 can silently leave out the checksums, see Design 1.
3. **Settings is not a group, and the library switcher is new in the panel.** Both are in the footer of the panel. The package draws a heading for each group, which would show "Settings" twice, and it scrolls the groups with the tree. The switcher moves from the top to the bottom, because the top row of the package has no place for it.
4. **The bar at the top is hidden while the panel is docked.** The master plan says that the bar appears with the panel. It would show a second title above each page until P5. The package has no option for this, so two CSS rules do it, and P5 removes them.
5. **Previews**: no step waits for the user (auto-approved mode). One set of pictures in P4.6a replaces the two previews of P4.5.
6. **Steps cut differently**: P4.4 is split in three (tree and menus, actions, panel parts), P4.6 in two (capture suite, other specs). P4.8 is new: product docs that would be wrong after this phase, and the packaged app from the "Verification" chapter.
7. **Behaviour changes that the user should know**:
   - The button at the top no longer switches between the full panel and icons only. It hides an expanded panel completely. Icons only is chosen in the menu beside it, and there the button widens the panel until the next choice. `Ctrl+B` and a click on the border do the same.
   - Several groups can be unfolded at the same time, and a second click on an entry no longer folds it. The arrow does.
   - Documents and Insights pages need one click instead of two.
   - "Add library folder" and "Create album" show on hover or keyboard focus, no longer always.
   - Dashboard and Find duplicates in the folder menu close the page in front (already decided in the master plan).
   - Library folders show their name. The full path is in the tooltip.
8. **For P5**: remove the two header rules, `MainAppSidebar` and `main-app-sidebar-active-section-id.ts`, and place the quick filters of an album in the bar.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Before the review

- The folder menu was cut off near the bottom of the window (found in P4.8, older than this phase). Fixed in `0cc8e42`.

### Round 1, `60024de..e49bcd4`

Fixed in the commit `P4.fix: Resolve the review findings`.

| # | Finding | Fix |
|---|---|---|
| 1 | Blocking. Below 768px the panel is a modal sheet, and the folder menu and the library menu took no click and no focus, because they lay on `body`. | Both menus are mounted inside the open sheet (`R/lib/menu-container.ts`). Escape closes only the menu. A dialog that the panel asks for closes the sheet first (`RC/app-frame/PanelSheetGuard.tsx`), because nothing outside of a modal sheet can be used. |
| 2 | Every save, so also every show and hide of the panel, looked for GPUs and dropped all native sessions. | `D/electron/ai-inference-gpu-preference.ts` remembers the applied GPU, for the start and for saves. Only another choice, or one that detection did not find, is applied again. |
| 3 | A change before the settings were read, or after a failed read, saved the defaults over the user's file. | Nothing is saved before the stored settings are in the store. |
| 4 | "ALL ALBUMS" folded on the first click from another page, and opened nothing. | It folds only while the list of all albums is the open page. |
| 5 | The open folder menu and library menu stayed when the panel was hidden. | Both close with the panel. |
| 6 | Escape in a dialog did not close it, but hid the floating panel behind it. | Escape closes a `ConfirmActionDialog`, unless its work is running, and no modal dialog passes it on. For the active TV broadcast it only closes the message, because Cancel stops the broadcast there. |
| 7 | Three sentences in the product docs described the old sidebar. | Corrected. |

### Round 2, `e49bcd4..3a62c9e`

Fixed in the commit `P4.fix: Close the gaps of the first fixes`.

| # | Finding | Fix |
|---|---|---|
| B1 | Blocking. In a narrow window, a press beside the folder menu did not close it, because the sheet is a dialog too. The library menu could open beside it. | `SidebarTree.tsx` leaves the sheet out when it looks for a dialog around the press. |
| B2 | Blocking. Native sessions that were created before the start applied the stored GPU kept the default one, and no later save dropped them. | `ai-inference-gpu-preference.ts` remembers which GPU the sessions can have, and drops them at the start too when it changes. This is safe during a face job: an image keeps the session that it holds, and the next one creates a new session. |
| N1 | Ctrl+B in a narrow window opened the sheet over a dialog and hid the dialog. | `PanelSheetGuard` closes the sheet again and does not report it, so the dialog keeps its input. |
| N2 | A model that failed to load stayed blocked until a restart, because a save no longer cleared the error. | `ensureFaceDetectionServiceRunning` tries the detector and the embedding model once more at the start of a job. |
| N3 | "Manage libraries" left the sheet open when Settings was already the open page. | `AppPanelFooter` calls `useAppPanelItemSelect()` for it, like the entry Settings. |
| N4 | The start could overwrite newer saved limits for parallel jobs while it waited for the GPU. | It sets the limits before that wait. |
| N5, N6 | Missing tests. | Unit tests for `PanelSheetGuard`, `menuContainer` and `albumListOpen` in the frame. The TV broadcast test closes the message with Escape and with "Got it". |
| N7 | The rule for dialogs of the panel was not written down. | `AGENTS.md` and `desktop-media.mdc` name `panelDialogs` and `PanelSheetGuard`. |

### Open observations

Listed and not changed:

- The menu of a photo (`MV/grid/media-item-actions-menu.tsx`) and the group picker in People (`RC/people-directory-group-cell.tsx`) only open downwards, so they can be cut off at the bottom of the window.
- `readSettingsLocked` in `D/electron/storage.ts` returns the defaults for any read error, not only for a missing file. Then the window takes the defaults for the stored settings, and the next change saves them.
- The optional face models (orientation, landmarks, age and gender) were skipped after a failed load until the GPU choice changed or the app restarted, because a save of the settings no longer clears that error. Fixed in the last fix commit: they are tried again after one minute (`electron/native-face/model-load-retry.ts`).
