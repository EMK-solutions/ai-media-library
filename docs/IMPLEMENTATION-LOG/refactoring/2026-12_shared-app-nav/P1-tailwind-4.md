# P1: Tailwind CSS 4 in the desktop client

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

`apps/desktop-media` compiles its styles with Tailwind 3.4 through PostCSS. The shared packages used in P4 need Tailwind 4. This phase moves the app to Tailwind 4 cleanly and breaks nothing.

The user decided on 2026-12-25: structure and functional logic stay, but the look, including the color theme, may and should improve. For this phase that means:
- Use the Tailwind 4 defaults. Do not rebuild v3 results, and add no compatibility stylesheet.
- Do not redesign either. A separate design phase before P4 does that. Small visible changes that come from v4 are fine.
- Fix what v4 breaks: lost spacing, unreadable text, overlaps, controls that cannot be reached.

Rules and facts:
- Rules to follow: [CLAUDE.md](../../../../CLAUDE.md) (Styling, Testing), [apps/desktop-media/AGENTS.md](../../../../apps/desktop-media/AGENTS.md) (Styling), [packages/media-viewer/AGENTS.md](../../../../packages/media-viewer/AGENTS.md).
- Earlier phases: none.
- Work only in `C:/EMK-Dev/worktrees/ai-media-library-shared-app-nav`. All paths below are relative to it.
- The facts below come from compiling the current code with both versions (3.4.19 and 4.3.5) and comparing the output.

Later phases build on this:
- The design phase changes theme values in one place, the `:root` block of `styles.css`.
- P4 imports `@emk/ui-kit/theme.css`. It defines the same token names in `@theme inline`, plus `@custom-variant dark (&:is(.dark *))`.

## Design

### `styles.css` after this phase

`apps/desktop-media/src/renderer/styles.css`, in this order:

1. `@import "tailwindcss" source(none);`
2. `@import "tw-animate-css";` (P4 adds `@import "@emk/ui-kit/theme.css";` after this line)
3. `@source "../";` (all of `src`) and `@source "../../../../packages/media-viewer/src";`. The same files as the old `content` list. `source(none)` stops v4 from scanning tests, docs and `electron/`.
4. `@custom-variant dark (&:is(.dark *));`
5. `:root`, unlayered, commented "Theme values. Change the look here". It holds the existing block, unchanged, plus:
   - `--radius: 0.5rem;` (the shared 8px, decided for the whole app)
   - `--ai-search-panel: #151d2e`, `--ai-search-control: #1d2940`, `--ai-search-border: #2a3550`, `--ai-search-text: #e8eefc`, `--ai-search-muted: #9fb0d4`, `--ai-search-accent: #6e9fff`
6. `@theme inline` block A, **shared tokens**, commented "Same names as @emk/ui-kit/theme.css; P4 replaces this block with that import".
7. `@theme inline` block B, **desktop-only tokens**.
8. `@layer base`:
   - new: `*, ::before, ::after, ::backdrop, ::file-selector-button { border-color: hsl(var(--border)); }`. In v4 a border without a color uses the text color, which would draw near-white lines
   - new: `[type="search"] { appearance: textfield; outline-offset: -2px; }`. v4 dropped this reset
   - the existing `body` and `button` rules, unchanged. Drop the `box-sizing` rule, Tailwind sets it
9. `@layer utilities { button:disabled { @apply cursor-not-allowed opacity-55; } }`, moved from `@layer base`, with a comment. In v4 every utility beats the base layer, so a disabled button with `cursor-pointer` or its own opacity would no longer look disabled. In this layer the rule still wins over single utilities and still loses to `disabled:*`.

`:root` stays unlayered on purpose: it then wins over the shared defaults of `@emk/ui-kit`, which sit in `@layer base`. The theme blocks only map names to these values, so nothing in them changes when the look changes.

Block A. Each value is `hsl(var(--<name>))` unless given:

| Tokens |
|---|
| `--color-background`, `--color-foreground`, `--color-card`, `--color-card-foreground`, `--color-popover`, `--color-popover-foreground` |
| `--color-primary`, `--color-primary-foreground`, `--color-secondary`, `--color-secondary-foreground`, `--color-muted`, `--color-muted-foreground` |
| `--color-accent`, `--color-accent-foreground`, `--color-destructive`, `--color-destructive-foreground`, `--color-border`, `--color-input`, `--color-ring` |
| `--color-chart-1` to `--color-chart-5` |
| `--radius-lg: var(--radius)`, `--radius-md: calc(var(--radius) - 2px)`, `--radius-sm: calc(var(--radius) - 4px)` |

Block B:

| Token | Value |
|---|---|
| `--color-success`, `--color-success-foreground`, `--color-warning` | `hsl(var(--success))`, `hsl(var(--success-foreground))`, `hsl(var(--warning))` |
| `--color-ai-search-panel`, `-control`, `-border`, `-text`, `-muted`, `-accent` | `var(--ai-search-panel)` and so on. No `hsl()`, the values are hex |

### v4 defaults that change the look and stay

Do not work around these:
- the default palette (`sky-400`, `amber-400` and `red-500` change most)
- line heights as ratios, so small text nested in larger text gets a tighter line
- `hover:` only on devices that can hover. The hidden row actions stay reachable: by keyboard focus, or by the right-click menu in the folder tree
- half-transparent placeholder text, and a slightly different `drop-shadow-md`
- rounded corners from `--radius: 0.5rem`: 4px for `rounded-sm`, 6px for `rounded-md`, 8px for `rounded-lg`. These were square before
- dark gray instead of light gray for borders without a color

### Classes that did nothing in v3 and start to work

All of them stay. None breaks a layout.

| Class | Where (under `components/`) | Decision |
|---|---|---|
| `bg-primary/12` | `<tr>` of the "This folder" rows in the dashboard tables (7 places) | Keep. The blue tint was intended, and the user agreed |
| `shadow-xs` | `ui/input.tsx`, `ui/select.tsx` trigger | Keep. Standard field shadow, hardly visible on dark |
| `max-h-(--radix-select-content-available-height)` | `ui/select.tsx` content | Keep. It keeps the list inside the window. The only list is about 280px high, less than the free space at the 720px minimum window height |
| `origin-(--radix-select-content-transform-origin)` | `ui/select.tsx` content | Keep. The list zooms from its trigger instead of its center |
| `outline-hidden` | `ui/select.tsx` item | Keep. The focused item has a background |
| `*:[span]:last:flex`, `*:[span]:last:items-center`, `*:[span]:last:gap-2` | `ui/select.tsx` item | Keep. Aligns icon and text |
| `duration-[120ms]` | `SidebarTree.tsx` row menu | Keep. 120ms instead of 150ms |
| `aria-invalid:*` | `ui/input.tsx`, `ui/select.tsx` | Keep. No caller sets `aria-invalid` yet |

### What was checked and needs no change

- **`rounded`** stays `rounded`. v4 still emits `0.25rem` for it. `rounded-sm` is a different value here, because it follows `--radius`.
- **`backdrop-blur`** without a suffix (4 uses) stays. It is still 8px. Only `backdrop-blur-sm` changes.
- **Table cells.** v4 removes the browser's 1px cell padding. Every cell with content sets its own vertical padding, so no row collapses and no rule is needed.
- **Swiper.** Its CSS and `swiper-viewer.css` are unlayered and now beat utilities. The viewer uses only `!flex !items-center !justify-center` on slides (important, so they still win) and inline styles.
- **`outline` with `outline-2`** on focus-visible links: v4 orders them correctly.
- **`max-w-screen-2xl`**, `!flex`, `ring-offset-*`, `[&_input]:placeholder:*`: v4 still emits the same result.
- **Inputs.** v4 makes inputs transparent. Every text input and select already sets a background. Only checkboxes and radios do not, and they ignore it.
- **TV page.** `src/tv-client` imports no stylesheet of the app. The built `tv.html` still links one shared chunk, `assets/swiper-viewer-<hash>.css` (Swiper and viewer styles). That chunk must stay free of Tailwind output.
- **Vite config.** `@tailwindcss/vite` is ESM-only with the same export shape as `@vitejs/plugin-react`, which already loads. No rename to `.mts`.

### Visual comparison method

A Playwright suite outside the default E2E folder, so CI and `test:e2e` never run it. It drives the **built** app through the existing fixture `tests/e2e/fixtures/app-fixture.ts` (fresh user data on each test).

| Item | Value |
|---|---|
| Config | `apps/desktop-media/playwright.visual.config.ts`: `testDir: "./tests/visual"`, other options as in `playwright.config.ts`, `retries: 0` |
| Capture | `tests/visual/capture-screens.spec.ts`, run with `pnpm run test:visual:capture`. Writes to `EMK_VISUAL_OUT_DIR` (absolute path, required, the spec throws when it is missing) |
| Compare | `tests/visual/compare-captures.spec.ts`, run with `pnpm run test:visual:compare`. Reads `EMK_VISUAL_BEFORE_DIR` and `EMK_VISUAL_AFTER_DIR`, writes diff images and `report.json` to `EMK_VISUAL_DIFF_DIR` |
| Library | `apps/desktop-media/test-assets/e2e-photos` (in git), through `openE2ePhotoLibrary` |
| Images | `C:/EMK-Dev/worktrees/ai-media-library-shared-app-nav-visual/`, outside git, folders `p1-before`, `p1-before-repeat`, `p1-after`, `p1-diff` |
| Window | `mainWindow.setViewportSize({ width: 1600, height: 1000 })`; `{ width: 1600, height: 3000 }` for screens marked tall. Tested in the project's Electron: PNGs come out at exactly this size |

Per screen the suite writes `<name>.png` and `<name>.json`. The PNG shows the picture, the JSON makes the comparison exact and covers content below the fold.

`tests/e2e/fixtures/visual-capture.ts` exports:

```ts
export interface StyleSnapshotEntry {
  path: string; // tag:nth-child chain from <body>, stable across class changes
  className: string;
  text: string; // own text nodes, trimmed, max 80 characters
  rect: { x: number; y: number; width: number; height: number };
  styles: Record<string, string>;
}
export function captureScreen(page: Page, outDir: string, name: string, options?: { tall?: boolean }): Promise<void>;
```

`captureScreen` does this, in order: set the viewport, add a style tag `*,*::before,*::after{transition:none!important;animation:none!important}`, move the mouse to `0,0`, wait for `document.fonts.ready` and for every visible `<img>` to be complete, collect the snapshot, take the PNG with `{ animations: "disabled", caret: "hide" }`, restore 1600x1000.

The snapshot takes every element with a non-zero rect and these computed styles: `display`, `font-size`, `font-weight`, `line-height`, `letter-spacing`, `color`, `background-color`, the four paddings, the four border widths, the four border colors (only when the width is above 0), `border-top-left-radius`, `box-shadow`, `opacity`, `cursor`, `outline-style`, `backdrop-filter`, `filter`, and for inputs the `::placeholder` color. Leave out margins and transforms: v4 reaches the same position in another way, and the rect shows it. Colors are converted in the page to `r,g,b,a` through a 1x1 canvas, because v4 returns `oklab(...)`. `box-shadow` layers with alpha 0 are dropped.

`tests/e2e/fixtures/visual-diff.ts` (pure, no Playwright import) exports:

```ts
export interface StyleDifference { path: string; className: string; property: string; before: string; after: string }
export function diffStyleSnapshots(before: StyleSnapshotEntry[], after: StyleSnapshotEntry[]): StyleDifference[];
```

Rules for `diffStyleSnapshots`:
- Match entries by `path`. An entry on one side only is a difference with property `missing` or `added`.
- Rect and pixel values: tolerance 0.5px. Colors: multiply r, g, b by alpha first, then tolerance 2 per channel, 0.01 for alpha.
- Skip the rect and text of entries whose text holds a date or time: `/\d{4}-\d{2}-\d{2}|\d{2}[./]\d{2}[./]\d{4}|\d{1,2}:\d{2}/`.
- Import the type `StyleSnapshotEntry` with `import type`, so Vitest does not load Playwright.

The compare spec also compares each PNG pair with `diff` from `jimp` (already a dependency), threshold 0.1, writes the diff image, and lists the changed share. It fails when a screen has any style difference, more than 0.1% changed pixels, or a missing file.

Screens (`photos` means: library opened, then `window.desktopApi.scanFolderMetadata({ folderPath, recursive: true })` awaited, grid visible):

| Name | How to reach it |
|---|---|
| `01-welcome` | Own `describe` with `e2eAllowAutoProductIntro: true`. Heading "Welcome to AI Media Library" visible |
| `02-empty` | App start, no library |
| `03-folders-grid` | `photos` |
| `04-folders-list` | Button "List view" |
| `05-quick-filters` | Test id `desktop-quick-filters-trigger`, menu `desktop-quick-filters-menu` visible |
| `06-more-actions` | Button "More actions" |
| `07-ai-search` | `button[title="Open AI search"]` |
| `08-folder-menu` | Right-click the library root row, `[data-sidebar-tree-menu]` visible |
| `09-sidebar-collapsed` | Button "Collapse", then restore with "Expand" |
| `10-viewer` | `openFirstPhotoInViewer` |
| `11-viewer-info` | Button "Show info", `.desktop-info-section-title` with text "Image file data" visible, all `details` opened |
| `12-viewer-face-tags` | Button "Face tags" (exact) |
| `13-summary` (tall) | Folder menu, menu item "Dashboard" (exact), heading "Folder tree analysis summary" visible, no loading spinner |
| `14-summary-subfolders`, `15-summary-face`, `16-summary-speech`, `17-summary-geo` (tall) | Tabs "Subfolders", "Face detection", "Speech to text", "Geo-location" |
| `18-people-add` | Sidebar "People", button "Add person" |
| `19-people-list` | Fill Name `Alex Sample` and birth date `2000-01-02`, button "Save", row visible |
| `20-people-edit` | Button "Edit name: Alex Sample" |
| `21-people-delete-dialog` | Button "Delete person: Alex Sample". Covers `ConfirmActionDialog`. Then "Cancel" |
| `22-people-tagged`, `23-people-untagged`, `24-people-groups` | Buttons "Tagged faces", "Untagged faces", "People groups" (exact) |
| `25-albums` | Sidebar "Albums" |
| `26-album-detail` | "New album title" filled with `Sample album`, button "Create" (exact), text "This album is empty." |
| `27-smart-album-year` | Sidebar "SMART ALBUMS", then "Best of Year" |
| `28-documents` | Sidebar "Documents", then "Invoices & Receipts" |
| `29-insights-hub` | `photos`, sidebar "Insights", "Folder analysis status", then main button "Back to images" (exact). The hub with one library |
| `30-duplicates` | `photos`, "Insights", "Duplicate files", heading `/Duplicates in folder/` |
| `31-settings` | Sidebar "Settings" |
| `32-settings-open` (tall) | Uncheck "Hide advanced settings" when checked, set `open = true` on every `details` in `main.main-panel` |
| `33-progress-dock` | Push the running-job snapshot as in `folder-ai-summary.spec.ts` (`pipelines.e2ePushQueueSnapshot`), button "Expand background operations panel" when visible |

Group the screens into tests by library state (welcome, no library, photos, people, albums and documents, insights, settings, dock), so one failure does not lose the rest. Scope sidebar clicks with `mainDesktopSidebar`.

## Steps

### [x] P1.1 Add the plan and capture the current look

- Files:
  - `docs/IMPLEMENTATION-LOG/refactoring/2026-12_shared-app-nav/*.md` (create, already written): commit all of them.
  - `apps/desktop-media/playwright.visual.config.ts` (create).
  - `apps/desktop-media/tests/e2e/fixtures/visual-capture.ts` (create): `StyleSnapshotEntry`, `captureScreen`.
  - `apps/desktop-media/tests/e2e/fixtures/visual-diff.ts` (create): `StyleDifference`, `diffStyleSnapshots`.
  - `apps/desktop-media/tests/visual/capture-screens.spec.ts` and `compare-captures.spec.ts` (create).
  - `apps/desktop-media/package.json` (change): scripts `test:visual:capture` and `test:visual:compare`, each `pnpm exec playwright test --config playwright.visual.config.ts tests/visual/<spec>`. No build inside them.
- No change to any style, component or dependency in this step.
- Do, in `apps/desktop-media`, before any other step starts:
  1. `pnpm run rebuild:native`, `pnpm run ensure:electron`, `pnpm run build`.
  2. Capture into `p1-before`, then again into `p1-before-repeat`.
  3. Compare the two. Both come from the same build, so any difference is noise. Remove the cause: wait for the content, or add the element to a named `UNSTABLE_PATHS` or `UNSTABLE_TEXT` list in `visual-diff.ts` with a comment saying why. Repeat until the comparison passes.
  4. Note whether `dist-renderer/tv.html` has a stylesheet link.
- Tests: `apps/desktop-media/tests/e2e/fixtures/visual-diff.test.ts` (Vitest already includes this folder): equal snapshots give no difference; 0.4px ignored and 0.6px reported; color off by 2 ignored and by 3 reported; a low-alpha color with other rgb but the same premultiplied value ignored; missing and added entries; an entry with a date in its text ignored for rect and text but not for color.
- Docs: none.
- Acceptance: `pnpm typecheck && pnpm test` pass. `p1-before` holds 33 PNG and 33 JSON files. The before and before-repeat comparison passes. `git status` shows no images and no change in `test-assets/`. By hand: open `03`, `13`, `21` and `32` and check that they show the named screen, loaded.
- Parallel: no

### [x] P1.2 Switch the build to Tailwind 4

The old config stays for this one step through `@config`, so each commit builds and runs. The look is not final yet.

- Files:
  - `apps/desktop-media/package.json` and `pnpm-lock.yaml` (change): in `devDependencies` set `tailwindcss` to `^4.3.5`, add `@tailwindcss/vite` `^4.3.5` and `tw-animate-css` `^1.5.0`, remove `autoprefixer`, `postcss` and `tailwindcss-animate`. Run `pnpm install` from the root with pnpm 10.16.1. Do not change the pnpm version (that is P4.1).
  - `apps/desktop-media/postcss.config.mjs` (delete).
  - `apps/desktop-media/vite.renderer.config.ts` (change): `import tailwindcss from "@tailwindcss/vite"`, `plugins: [react(), tailwindcss()]`. Leave `vite.main.config.ts` and `vitest.config.ts` alone.
  - `apps/desktop-media/tailwind.config.ts` (change): remove the `tailwindcss-animate` plugin (`plugins: []`).
  - `apps/desktop-media/src/renderer/styles.css` (change): replace the three `@tailwind` lines with `@import "tailwindcss" source(none);`, `@import "tw-animate-css";` and `@config "../../tailwind.config.ts";`. Leave the rest.
- Tests: none new.
- Docs: none.
- Acceptance: the check command passes, `pnpm install --frozen-lockfile` passes, `pnpm-lock.yaml` has no `tailwindcss@3`, `autoprefixer` or `tailwindcss-animate`. The built `dist-renderer/tv.html` has the same stylesheet links as noted in P1.1. By hand: `pnpm dev` starts, and changing a class in a component updates the window without a restart.
- Parallel: no

### [x] P1.3 Move the theme into CSS

- Files:
  - `apps/desktop-media/src/renderer/styles.css` (change): as in Design. Remove the `@config` line.
  - `apps/desktop-media/tailwind.config.ts` (delete).
- Tests: none new.
- Docs: none (P1.5).
- Acceptance: the check command passes. In the built CSS (`apps/desktop-media/dist-renderer/assets/main-*.css`):
  - `.bg-ai-search-panel`, `.bg-success`, `.text-warning` and `.bg-primary\/12` exist
  - `.rounded` is `.25rem`, and `.rounded-md` uses `var(--radius)`
  - `button:disabled` sits in the utilities layer
  - by hand: the app starts dark, and changing `--primary` in `:root` recolors the primary buttons (then undo it)
- Parallel: no

### [x] P1.4 Rename changed utilities and fix lost spacing

Edit by hand or with a small throwaway script. **Do not run `@tailwindcss/upgrade`**: it would rename `rounded` to `rounded-sm`. Change only `.tsx` files in `apps/desktop-media/src/renderer` and `packages/media-viewer/src`.

**A. Rename**, in this order, as whole class names including variants such as `focus-visible:`:

| From | To | Count |
|---|---|---|
| `shadow-sm` | `shadow-xs` | 15 |
| `shadow` (only `DesktopAlbumDetailPanel.tsx` line 117) | `shadow-sm` | 1 |
| `backdrop-blur-sm` (`ConfirmActionDialog.tsx`, `folder-ai-summary/PipelineOnboardingModal.tsx`, `guided-content/guided-slide-panel.tsx`, `onboarding/ai-models-reference-sheet.tsx`) | `backdrop-blur-xs` | 4 |
| `outline-none` | `outline-hidden` | 24 |

**B. Fix `space-y`.** In v3 the spacing beat a child's own `m-0`. In v4 the `m-0` wins and the gap disappears. The direct children of all `space-x/y` uses were checked in the source, and these are the ones that lose their gap. Remove `m-0` from them (headings, paragraphs and lists already have no margin):

| File (under `components/`) | Element |
|---|---|
| `DesktopSettingsSection.tsx` 494 | `<h1>` |
| `DesktopSettingsSection.tsx` 1036 and 1041 | `<p>` and `<ol>` in the Windows GPU guide |
| `DesktopSettingsSection.tsx` 1130 | `<p>` in AI image search |
| `DesktopSettingsSection.tsx`, block starting at 1232 | both `<p>` under the keyword thresholds |
| `insights/desktop-insight-library-pick-hub.tsx` 24, 27 and 29 | `<h1>`, `<p>` and `<ul>` |
| `PipelineConcurrencySettings.tsx` 52 | `<p>` |

Leave `mt-1` on the label in `semantic-search-person-groups-bar.tsx`: the margins collapse to the same 8px.

- Tests: no new tests. No existing test asserts a renamed class.
- Docs: none.
- Acceptance: the check command passes. A search of the two source folders finds no `outline-none`, no `backdrop-blur-sm`, and exactly one `shadow-sm`. The number of `rounded` classes is unchanged.
- Parallel: no

### [x] P1.5 Find and fix breakage, update the docs

The comparison finds candidates. It does not have to reach zero differences.

- Files:
  - `apps/desktop-media/tests/e2e/fixtures/visual-diff.ts` (change): add

    ```ts
    export interface BreakageSignal {
      kind: "missing" | "lost-gap" | "overlap" | "size";
      path: string;
      className: string;
      before: string;
      after: string;
    }
    export function findBreakage(before: StyleSnapshotEntry[], after: StyleSnapshotEntry[]): BreakageSignal[];
    ```

    | Kind | Reported when |
    |---|---|
    | `missing` | an element of the before snapshot is not in the after snapshot |
    | `lost-gap` | two neighboring siblings, one above the other, had a gap of 4px or more, and less than half of it is left |
    | `overlap` | two siblings did not overlap before and now overlap by more than 1px in both directions |
    | `size` | width or height changed by more than 8px and more than 20% |

    Siblings are entries with the same parent path. Neighbors are two siblings that follow each other in `:nth-child` order among the captured entries. Match before and after by `path`, and skip `UNSTABLE_PATHS`. For `lost-gap`, `overlap` and `size`, `before` and `after` hold the pixel value; `path` is the second sibling.

  - `apps/desktop-media/tests/visual/compare-captures.spec.ts` (change): write the signals per screen to `breakage.json` in `EMK_VISUAL_DIFF_DIR`. All files must be written for all screens before the spec fails.
  - `styles.css` or components (change), as the findings show.
- Do, in `apps/desktop-media`:
  1. `pnpm run build`, capture into `p1-after`, compare `p1-before` with `p1-after` into `p1-diff`. **The compare command is expected to fail here**, because colors and corners changed. Use its files.
  2. Look at all 33 image pairs and go through `breakage.json`.
  3. Decide each finding with the table below, fix what is broken, and repeat until nothing broken is left.

| Broken: fix it | Not broken: leave it |
|---|---|
| Elements that had space between them now touch, or a gap is less than half of before | Another color, corner, shadow, blur or border tone |
| Text or controls overlap, are cut off, or wrap where they did not | Text lines closer together, and content that moves up or down because of it |
| Text or an icon is hard to read: contrast below 4.5:1 for text, 3:1 for icons and large text, and it was not below that before | Low contrast that was there before. Note it for the design phase |
| A control is missing, cannot be reached, or shows no focus mark, disabled state or selected state | A class from "start to work" in Design now has its effect |
| A border or background sticks out of a rounded parent, or a corner is rounded on a one-sided line such as a tab underline | Rounded corners as such |
| A page scrolls sideways, or a sticky header no longer covers the rows below it | Up to 12px more space at the end of the Settings page (hidden last cards) |

  How to decide:
  - Structure and function count, taste does not. If the finding is not in the left column, it is not broken.
  - Do not restyle while fixing. Use the smallest change that restores what was lost, with standard Tailwind classes and theme tokens.
  - Fix it in the component. When one cause affects more than three components, fix it once in `@layer base` of `styles.css`.
  - Still unsure after checking the left column: leave it, and list it in the pull request under "For the design phase" with the screen name.
- Tests: `visual-diff.test.ts` (change): one case that reports and one that does not for each kind; a gap that shrinks from 12px to 8px is not reported; siblings next to each other do not count as `lost-gap`; an element that overlapped before is not reported.
- Docs:
  - `apps/desktop-media/AGENTS.md`, Styling: theme values are in `:root` of `src/renderer/styles.css`, and the `@theme inline` blocks map them to classes (remove the `tailwind.config.ts` link). `styles.css` is for imports, `@source`, `@theme`, `:root` values and base resets. Dark mode is `@custom-variant dark`. Add: "`rounded` is 4px, `rounded-sm/md/lg` follow `--radius`. Do not run the Tailwind upgrade tool" and "Inside `space-y-*`, children must not set their own `m-0`". Add the two `test:visual:*` commands under Commands, with their environment variables.
  - `CLAUDE.md`, project table and Styling: Tailwind CSS 4, the dark mode line, `@tailwind` layers replaced by `@import`, `@theme` and theme values.
  - `.cursor/rules/desktop-media.mdc` and `.cursor/rules/project-rules.mdc`: the same changes.
  - `docs/ARCHITECTURE/media-system-architecture.md` line 442: Tailwind CSS 4.
- Acceptance: the check command passes. Every entry of `breakage.json` is either gone or matches the right column; the pull request groups the remaining ones by cause. By hand in the **built** app (`pnpm start`):
  - tab through a dialog, a settings input and a dashboard table link: each shows a focus mark
  - hover a folder row, a menu item and a people row: hidden actions appear
  - a disabled button looks disabled
  - open the person select under People, Untagged faces (needs a library with detected faces): it opens inside the window, and the list scrolls to its end
  - open a photo and a video in the viewer, use the thumbnail strip, full screen and the info panel
  - at the minimum window size (1024x720) the toolbar and the dashboard tables are usable
  - open the TV page in a browser: unchanged
- Parallel: no

## Risks and edge cases

- **The before images cannot be taken later from this branch.** If they are lost, or the capture list changes after P1.2, check out the P1.1 commit in a temporary worktree and capture again.
- **Dates in the UI.** Capture before and after on the same day when possible. A neighbor of a date text can shift by a pixel.
- **Screen scale.** Capture before and after on the same monitor.
- **Stale build.** The capture runs whatever is in `dist-renderer`. Build before every capture.
- **States the captures do not show:** hover, focus, disabled, and screens that need detected faces or places. The checks by hand in P1.5 cover them.
- **Colors outside the theme.** The components hold about 96 fixed hex colors in classes such as `bg-[#151d2e]`, and about 118 palette classes such as `text-amber-400`. They do not follow `:root`. This phase leaves them; the design phase has to replace those it wants to change.
- **Shared panel in P4.** The global `button` rule and the `button:disabled` rule also reach the shared panel. P4.2 names only the first; the P4 plan must cover both.
- **CI.** The lockfile must hold the Linux binaries of `@tailwindcss/oxide` and `lightningcss`. pnpm records all platforms by default. Do not install with `--no-optional`. If hover-dependent E2E tests fail only in CI, check first whether that machine reports `(hover: hover)`.

## Deviations from the master plan

The step list and order stay the same. Additions:

1. **P1.1** adds a committed capture and compare suite, because the repository has no screenshot tooling. The user was asked about it on 2026-12-25. Later phases can reuse it.
2. **P1.2** also removes the direct `postcss` dependency. Only the deleted config used it. The step keeps `tailwind.config.ts` through `@config`, so the commit builds on its own.
3. **P1.3** also moves the `ai-search` colors to `:root`, so the design phase finds all theme values in one place, and keeps two rules v4 would lose: search inputs and disabled buttons.
4. **P1.4** also renames `backdrop-blur-sm` (4) and bare `shadow` (1), which changed their meaning in v4.
5. **P1.5** adds the `findBreakage` helper with tests, and also updates `.cursor/rules/project-rules.mdc` and the architecture doc.
6. **P1.5** puts `findBreakage` in `tests/e2e/fixtures/visual-breakage.ts`, not in `visual-diff.ts`, because of the file size limit.
7. Outside the scope of P1: `folder-speech-language-coverage.test.ts` expected 0 spoken videos without a search index, but its data has 3. It was wrong since #79 and failed on CI.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

- **B1 (blocking), fixed in P1.fix.** `overflow-clip` on the frames of the five dashboard tables cut off a table wider than its frame, and the pane could not scroll to the hidden columns. The frames now also set `min-w-fit`. Checked in the built app at 1024x720 with 26 subfolders, one with a long name, and at 1600x1000.
- **N1 (nit), fixed in P1.fix.** A collapsed settings card showed its header background outside the bottom corners.
- **N2 (nit), left for the design phase.** Square underline under the rounded People tabs.
- **N3 (nit).** The capture suite uses a library without subfolders at 1600px, so it cannot show cut-off columns. Checked by hand at 1024x720 in P1.fix. The design phase should capture the dashboard with subfolders at that size.
- **N4 (nit), fixed in P1.fix.** Status line and the `findBreakage` deviation.
- **For the design phase, seen during the B1 check.** When a dashboard table is wider than the pane, the sticky title and tab bar stays as wide as the pane. When scrolled down, rows show above the table header to the right of that bar: a 20px strip at first, more after a sideways scroll. The tables did this under Tailwind 3 too.

Round 2 (bf832fe, 5734dfe): no blocking findings. Two wording nits, fixed.
