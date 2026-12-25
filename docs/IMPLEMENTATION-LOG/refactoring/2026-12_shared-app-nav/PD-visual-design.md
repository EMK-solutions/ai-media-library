# PD: Visual design of the whole app

Master plan: [master-plan.md](./master-plan.md) · Status: todo

## Context

The app grew without one design. It mixes near-black pages with navy panels, has three looks for "active", icons up to 80px, titles from 18 to 36px, and shows work that was never started in red. The user approved the look in [design-mockup.html](./design-mockup.html), theme "Graphite + blue". This phase brings every screen to that look.

**Scope**
- Only the look changes. No function is added, removed or moved. The texts and buttons in the mockup are examples.
- The navigation panel (P4) and the top bar (P5) are not designed here. The old sidebar gets the new colors and nothing else.
- Dialogs are not replaced with `@emk/ui-kit` controls. The package is not installed before P4.

**Rules**
- [CLAUDE.md](../../../../CLAUDE.md) (sections 2, 4, 7, Styling, Testing), [apps/desktop-media/AGENTS.md](../../../../apps/desktop-media/AGENTS.md) (Styling), [packages/media-viewer/AGENTS.md](../../../../packages/media-viewer/AGENTS.md).
- `packages/media-viewer` must not import from the app, use `lucide-react` or shadcn. It has its own inline icons.
- Tailwind 4: no `m-0` on children of `space-y-*`, never run the upgrade tool, no new BEM classes in `styles.css`.
- The user confirms every main part of a change in the running app **before** its commit. See "Preview and confirmation".

**What earlier phases left**
- P1: `:root` in `styles.css` is unlayered on purpose. It beats `@emk/ui-kit/theme.css`, which P4 imports. The TV page (`dist-renderer/tv.html`) links the shared `swiper-viewer` chunk, so `swiper-viewer.css` must stay free of Tailwind and must work without the app's variables.
- P3: navigation actions. This phase does not touch `actions/` or `App.tsx`.

**What later phases build on**
- P4 imports `@emk/ui-kit/theme.css` and shows the shared panel. All tokens it reads have their value after PD.1a.
- P5.1 deletes the first row of the folder view header. PD.3a builds that row so that nothing else depends on it.

**Where to work**: `C:/EMK-Dev/worktrees/ai-media-library-shared-app-nav`, branch `feat/shared-app-nav-design` from `dev` after the P3 merge. All paths below are relative to it. `R/` means `apps/desktop-media/src/renderer/`, `RC/` means `R/components/`, `MV/` means `packages/media-viewer/src/`.

**Check** (every step): `pnpm typecheck && pnpm test`, then in `apps/desktop-media`: `pnpm build` and `pnpm test:e2e:ci-smoke`. Two unit tests of `native-face-real-image` fail on this machine without this work, because they download a picture from a website.

The full E2E suite has failures that are older than this phase: `folder-ai-summary` (2), `photo-analysis-warmup-cancel`, `quick-filters`, `search-timing-diag`, `semantic-search` (3), `video-face-detection`. Before PD.1a, run the full suite once and write the names of the failing tests to `…-visual/pd0/e2e-before.txt`. "Specs pass" in a step means: no failure that is not in this list.

## Design

### 1. Tokens (`R/styles.css`)

Values are HSL triples, like in `@emk/ui-kit/theme.css`. Each triple gives exactly the approved hex.

| Variable | Value | Hex | Used for |
|---|---|---|---|
| `--background` | `220 5.9% 10%` | #18191b | page |
| `--foreground`, `--card-foreground`, `--popover-foreground`, `--secondary-foreground`, `--accent-foreground` | `240 5.9% 93.3%` | #ededef | text |
| `--card`, `--popover` | `225 5.9% 13.3%` | #202124 | cards, tables, menus, dialogs |
| `--secondary`, `--muted`, `--accent` | `220 7.1% 16.5%` | #27292d | hover and quiet fills. In shadcn "accent" is the hover surface, not the blue |
| `--muted-foreground` | `222 5.7% 65.9%` | #a3a6ad | secondary text |
| `--border` | `222.9 6.7% 20.6%` | #313338 | lines, card edges, progress track |
| `--input` | `221.5 5.5% 46.5%` | #70747d | edge of text fields and selects. **New color**, see Contrast |
| `--primary` | `219.7 69.6% 51%` | #2b66d9 | fill of the main button only |
| `--primary-foreground`, `--destructive-foreground` | `0 0% 100%` | #ffffff | text on those fills |
| `--highlight` (new) | `217.9 100% 73.9%` | #7aabff | selection, links, focus, progress |
| `--ring` | same as `--highlight` | #7aabff | focus |
| `--destructive` | `2.4 58.9% 49.6%` | #c93a34 | red fills and red borders. **New color**: white text on #f58078 is not readable |
| `--destructive-text` (new) | `3.8 86.2% 71.6%` | #f58078 | red text and icons |
| `--success` | `152.9 50.2% 55.9%` | #56c794 | done |
| `--warning` | `38.9 83.8% 61.4%` | #efb54a | needs attention |
| `--sidebar-background` | `220 7.7% 7.6%` | #121315 | sidebar, progress dock, photo background |
| `--sidebar-foreground`, `--sidebar-accent-foreground` | as `--foreground` | | |
| `--sidebar-accent` | as `--accent` | #27292d | hover in the panel |
| `--sidebar-border` | as `--border` | | |
| `--sidebar-primary`, `--sidebar-primary-foreground` | as `--primary`, `--primary-foreground` | | |
| `--sidebar-ring` | as `--highlight` | | |
| `--radius` | `0.5rem` (unchanged) | | |

`--success-foreground` gets the value of `--foreground`. Nothing uses it since PD.4c. PD.7 deletes it. The chart names stay in block A without a value, as today.

**`@theme inline` block A** (names shared with `@emk/ui-kit/theme.css`) gets these additions, spelled exactly as in that file:
`--color-sidebar: hsl(var(--sidebar-background))`, `--color-sidebar-foreground`, `--color-sidebar-primary`, `--color-sidebar-primary-foreground`, `--color-sidebar-accent`, `--color-sidebar-accent-foreground`, `--color-sidebar-border`, `--color-sidebar-ring` (each `hsl(var(--sidebar-…))`), `--text-color-destructive: hsl(var(--destructive-text))`, `--text-color-destructive-foreground: hsl(var(--destructive-foreground))`.

**Block B** (desktop only) becomes:

```
--color-highlight: hsl(var(--highlight));
--color-tint: hsl(var(--highlight) / 0.14);
--text-color-primary: hsl(var(--highlight));
--border-color-primary: hsl(var(--highlight));
--ring-color-primary: hsl(var(--highlight));
--color-success: hsl(var(--success));
--color-warning: hsl(var(--warning));
--color-overlay: hsl(0 0% 0% / 0.6);
--color-scrim: hsl(var(--sidebar-background) / 0.75);
```

plus `--color-success-foreground` and the six `--color-ai-search-*` lines until PD.7.

The three `*-color-primary` lines are the same trick the shared theme uses for `text-destructive`. Checked with the installed Tailwind 4.3.5: `text-primary`, `border-primary`, `border-l-primary` and `ring-primary` become #7aabff, while `bg-primary` stays #2b66d9. So the existing `text-primary` and `border-primary` uses are right without an edit, and the link variant of the shared button is readable too.

**One rule for the blue**: text, borders and rings `primary`. Solid fills other than a main button `bg-highlight` (progress, count badge, with `text-background` on it). Selected surfaces `bg-tint`. `bg-primary` only through `buttonClass({ variant: "primary" })`. Never `bg-primary/10` and the like outside `button-class.ts`.

**AI search tokens.** In PD.1a the six variables point to the shared ones, so all 228 uses change color at once: panel → `hsl(var(--card))`, control → `hsl(var(--background))`, border → `hsl(var(--border))`, text → `hsl(var(--foreground))`, muted → `hsl(var(--muted-foreground))`, accent → `hsl(var(--highlight))`. Each step then replaces the class names in its files (rule M1). PD.7 deletes the variables.

### 2. Base rules (`R/styles.css`)

In `@layer base`:
- `body`: add `text-sm`. Text without its own size becomes 14px instead of 16px.
- `button`: `cursor-pointer rounded-md border border-border bg-transparent px-2.5 py-1 text-sm text-inherit`, and `button:hover:not(:disabled) { background-color: hsl(var(--accent)) }`.
- New `:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 2px; }`. `[type="search"]` keeps its offset of -2px.
- New `::placeholder { color: hsl(var(--muted-foreground)); opacity: 1; }`. The Tailwind default is half transparent text and misses 4.5:1 on cards.
- New `:root { accent-color: hsl(var(--highlight)); }`, for checkboxes, radio buttons and sliders.
- `button:disabled` in `@layer utilities` stays.

`electron/window.ts` has `backgroundColor: "#0a0a0a"`. It becomes `#18191b`, so the window does not flash.

**Sizes.** Three text sizes: `text-base` (16px, weight 600) for page and dialog titles, `text-sm` (14px) for everything else, `text-xs` (12px) for status words, captions, badges and column group labels. Section and card headings are `text-sm font-semibold`. No uppercase labels. Icons 16px, 14px only inside `text-xs` rows and 24px buttons. Radius: `rounded-md` for controls, `rounded-lg` for cards, tables, menus and dialogs, `rounded-full` for dots, bars and avatars.

Muted text is used without an opacity (`text-muted-foreground/70` and `opacity-75` fall under 4.5:1).

### 3. Contrast

Computed with the WCAG formula. Text needs 4.5, control edges, icons and focus need 3.

| | page | sidebar | card | hover | tint on page | tint on card | tint on hover |
|---|---|---|---|---|---|---|---|
| text #ededef | 15.05 | 15.90 | 13.77 | 12.46 | 11.69 | 10.67 | 9.62 |
| muted #a3a6ad | 7.22 | 7.63 | 6.60 | 5.98 | 5.61 | 5.12 | 4.61 |
| highlight #7aabff | 7.62 | 8.05 | 6.97 | 6.31 | 5.92 | 5.40 | 4.87 |
| success #56c794 | 8.37 | 8.85 | 7.66 | 6.93 | 6.50 | 5.93 | 5.35 |
| warning #efb54a | 9.53 | 10.07 | 8.72 | 7.89 | 7.41 | 6.76 | 6.09 |
| red text #f58078 | 6.90 | 7.30 | 6.32 | 5.72 | 5.36 | 4.89 | **4.41** |
| input edge #70747d | 3.76 | 3.97 | 3.44 | 3.11 | – | – | – |
| line #313338 | 1.39 | 1.47 | 1.27 | 1.15 | – | – | – |

Other pairs: white on #2b66d9 5.24, on its hover state (85%) 6.40, white on #c93a34 5.07, dark text on a #7aabff badge 7.62. Progress on the track #313338: highlight 5.48, success 6.02, warning 6.85, red text color 4.96. Red text on `bg-destructive/15`: 6.12 on the page, 5.62 on a card. #ededef on `bg-scrim` over a white photo is above 7, the star yellow #fbbf24 there 4.99.

What follows from it:
- The approved line color #313338 is a divider, not a control edge. Text fields and selects use `border-input`. Buttons keep the line color, because their word or icon identifies them.
- Red text on a hovered selected row misses 4.5. Selected rows have no hover color (`bg-tint` without `hover:bg-accent`).
- The focus ring on a light photo has 2.3. Focused thumbnails get the ring plus a 2px dark gap (`outline-offset: 2px` on the dark page does this). Controls over photos sit on `bg-scrim`, where the ring has more than 3.

### 4. Status

One type replaces `SummaryStatusTone` (`green`, `amber`, `red`, `neutral`).

`R/lib/work-status.ts` (pure, created in PD.1b):

```ts
export type WorkStatus = "empty" | "notStarted" | "inProgress" | "attention" | "failed" | "done";
export function pipelineWorkStatus(pipeline: FolderAiPipelineCounts): WorkStatus;
export function rollupWorkStatus(rollup: FolderAiSidebarRollup): WorkStatus | "photoWaiting";
export function workStatusTextClass(status: WorkStatus): string;   // empty, notStarted: text-muted-foreground · inProgress: text-primary · attention: text-warning · failed: text-destructive · done: text-success
export function workStatusFillClass(status: WorkStatus): string;   // bg-muted-foreground · bg-highlight · bg-warning · bg-destructive-text (see below) · bg-success
export function workStatusLabel(status: WorkStatus, detail?: { percent?: string }): string;
```

`failed` fills use `bg-[hsl(var(--destructive-text))]` in this one place, because `bg-destructive` is the darker red.

`pipelineWorkStatus`, first match wins, with `processed = min(doneCount + failedCount, totalImages)`:
1. `totalImages <= 0` → `empty`
2. `processed === 0` → `notStarted`
3. `processed < totalImages` → `inProgress`
4. `doneCount <= 0` → `failed` (every file failed)
5. `issueCount > 0` or `speechMissingSearchCount > 0` → `attention`
6. otherwise → `done`, also when some files failed

A finished run where only some files failed is `done` in green, with the count beside it in red: "Done · 3 failed" (user, 2026-12-25). The red part is its own element with `data-failed-count` and `text-destructive`. Dot, bar and card keep the green status. The count also shows beside `inProgress` and `attention` where the app shows it today. `failedCountLabel(count: number): string | null` in `work-status.ts` returns "3 failed", or null for 0.

`rollupWorkStatus`: `empty` → `empty`, `not_done` → `notStarted`, `partial` → `inProgress`, `all_done` → `done`, `photo_analysis_waiting` → `photoWaiting`, `failed` → `failed`.

`workStatusLabel`: `empty` "—", `notStarted` "Not started", `inProgress` the percent or "In progress", `attention` "Needs attention", `failed` "All failed", `done` "Done". The words are new entries in `R/lib/ui-text.ts`: `workStatusNotStarted`, `workStatusInProgress`, `workStatusAttention`, `workStatusFailed`, `workStatusDone`.

A status is never shown by color alone. There is always a word, a percent, or a different mark.

| Mark | done | in progress | not started | needs attention | failed | empty |
|---|---|---|---|---|---|---|
| Dot (strip) | filled green | filled blue | hollow gray | filled amber | filled red | hollow gray, or no entry in a folder without photos |
| Tree icon | today's check icon, green | `Square` blue | `Square` gray | – | `SquareX` red | today's thin `Square`, gray |

The user setting `folderIconWhenPhotoAnalysisPending` (red, amber, green) stays with its three options. It only maps to `text-destructive`, `text-warning`, `text-success`.

### 5. Shared primitives

In `RC/ui/`. The names differ from `@emk/ui-kit` on purpose where the API differs.

| File | Export | Replaces |
|---|---|---|
| `ui/button-class.ts` | `buttonClass(options?: { variant?: "primary" \| "secondary" \| "ghost" \| "danger"; size?: "default" \| "sm" \| "icon" \| "iconSm"; selected?: boolean; className?: string }): string` | `iconBtnClass`, `summaryCardActionButtonClass` and its 5 copies, the two dock button copies, 4 copies of the 24px run button, 36px close buttons, one-off blue buttons |
| `ui/tab-list.tsx` | `TabList<T extends string>(props: { label: string; tabs: ReadonlyArray<{ id: T; label: ReactNode }>; activeId: T; onChange: (id: T) => void; className?: string }): ReactElement` | dashboard tabs, nested dashboard tabs, People tabs, smart album bars |
| `ui/page-header.tsx` | `PageHeader(props: { title: ReactNode; level?: 1 \| 2; titleAccessory?: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }): ReactElement` | 11 page titles in the app |
| `ui/help-button.tsx`, `ui/refresh-button.tsx` | `HelpButton(props: { label: string; onClick: () => void })`, `RefreshButton(props: { label: string; busy: boolean; disabled?: boolean; onClick: () => void })`, added in PD.4a | their copies on the People and Documents pages |
| `ui/notice.tsx` | `Notice(props: { tone: "attention" \| "failed"; children: ReactNode; action?: ReactNode; className?: string }): ReactElement` | amber and red boxes |
| `ui/progress-bar.tsx` | `ProgressBar(props: { percent: number; label: string; status?: WorkStatus; className?: string }): ReactElement` | 3 progress bars |
| `ui/status-dot.tsx` | `StatusDot(props: { status: WorkStatus; className?: string }): ReactElement \| null` | strip marks |
| `ui/data-table.ts` | `dataTableFrameClass`, `dataTableClass`, `dataTableHeadCellClass`, `dataTableCellClass`, `dataTableRowClass(options?: { selected?: boolean }): string` | table classes copied in 5 dashboard tables, failed list, documents |

Details, so nobody has to choose:
- `buttonClass` base: `inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border text-sm font-medium shadow-none transition-colors`. Default: `secondary`, `default`.
  - `primary`: `border-transparent bg-primary text-primary-foreground hover:bg-primary/85`
  - `secondary`: `border-border bg-transparent text-foreground hover:bg-accent`
  - `ghost`: `border-transparent bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground`
  - `danger`: `border-destructive bg-transparent text-destructive hover:bg-destructive/15`
  - `selected` (toggles) overrides the colors: `border-transparent bg-tint text-primary hover:bg-tint hover:text-primary`
  - sizes: `h-8 px-3 py-0`, `h-7 px-2.5 py-0 text-xs`, `size-8 p-0`, `size-6 p-0`
  - built with `cn`, `className` last. No `outline-hidden`, no scale on hover.
- `TabList`: `role="tablist"` with `aria-label`, buttons with `role="tab"` and `aria-selected`. Container `flex flex-wrap gap-x-5 border-b border-border`. Tab `-mb-px rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 py-2 text-sm text-muted-foreground hover:bg-transparent hover:text-foreground`, selected `border-primary font-semibold text-foreground`. Tab stops at the active tab only. Left, Right, Home and End move to the other tabs and open them (corrected in PD.fix, before: "No arrow keys"). `panelId` and `tabPanelProps` connect the tabs with their content where both are in the same component. The info panel of the viewer works the same way.
- `PageHeader`: `h1` (or `h2`), `m-0 min-w-0 truncate text-base font-semibold`, actions on the right, description `text-sm text-muted-foreground` below. `titleAccessory` stands beside the heading but outside it, so the help button does not change the heading text. No bottom margin, the page sets it.
- `Notice`: `rounded-lg border px-3 py-2 text-sm text-foreground` with a 16px `TriangleAlert`. `attention`: `border-warning/50 bg-warning/10`, icon `text-warning`. `failed`: `border-destructive bg-destructive/15`, icon `text-destructive`, `role="alert"`.
- `ProgressBar`: `role="progressbar"` with `aria-valuenow/min/max` and `aria-label`, `h-1 overflow-hidden rounded-full bg-border`, fill `workStatusFillClass(status ?? "inProgress")`, value clamped to 0..100, and at least 2% wide when above 0.
- `data-table`: frame `overflow-clip rounded-lg border border-border bg-card`, table `w-full border-collapse text-sm`, head cell `border-b border-border bg-card px-3 py-2 text-left text-sm font-medium text-muted-foreground`, cell `border-b border-border px-3 py-2 align-top`, row `hover:bg-accent`, selected row `bg-tint`. Number cells add `text-right tabular-nums`.

`packages/media-viewer` cannot import these. Small copies go in `MV/ui-classes.ts` (created in PD.4a, not exported from `index.ts`): `iconButtonClass`, `pageTitleClass`, the secondary, primary and selected button, and the small toggles of the rotation review. The viewer keeps inline styles, because the TV page has no Tailwind.

`R/hooks/use-dialog-focus.ts` (created in PD.5b): `useDialogFocus(open: boolean): RefObject<HTMLDivElement | null>`. It keeps Tab and Shift+Tab inside the element, moves focus into it on open unless something inside has it already, and gives focus back to the previous element on close.

### 6. Replacement rules

| Rule | Old | New |
|---|---|---|
| M1 | `ai-search-panel` / `control` / `border` / `text` / `muted` / `accent` | `card` / `background` / `border` (`input` on text fields) / `foreground` / `muted-foreground` / `primary` for text, border, ring; `highlight` for fills; `tint` for selected chips |
| M2 | navy surfaces `#151d2e #101623 #1a2333 #1d2940 slate-950` | `bg-card`, or `buttonClass` on a button |
| M3 | navy and slate lines `#2a3550 #3d4a63 #404a63 #2a3040 #4a5575 slate-600/700` | `border-border` |
| M4 | light text `#e8eefc #d3def6 #c5d3ef #d4dff5 slate-100/200`; dim text `#9fb0d4 #8ea3ce #aab4cc #a8b8d8 gray-400/500 slate-300/400/500` | `text-foreground`; `text-muted-foreground` |
| M5 | "active" looks `#445484/#1f2740`, `#222a3d`, `#2a2f50`, `border-indigo-500`, `border-primary bg-primary/10`, `bg-primary/5…20` | `buttonClass({ selected: true })` on buttons, `bg-tint` on rows and cards |
| M6 | hover `#1b273f #1e2a40 #232d42 #3e5378 #556380 slate-700/800 hover:border-indigo-500` | `hover:bg-accent`, no hover border |
| M7 | `bg-indigo-500 text-white` badge; `accent-indigo-500`, `accent-primary`, `[accent-color:…]` | `bg-highlight text-background`; delete, the base rule covers it |
| M8 | progress `#79d7a4`, `sky-400`, track `#20293d` | `ProgressBar` |
| M9 | `red-*` text; `red-*` boxes | `text-destructive`; `Notice tone="failed"` |
| M10 | `amber-*` text; `amber-*` boxes; `amber-*` borders and rings | `text-warning`; `Notice tone="attention"`; `border-warning`. Drop the `dark:` twin |
| M11 | `green-*`, `emerald-*`, `text-[hsl(var(--success))]` | `text-success`, or `buttonClass({ variant: "primary" })` on a confirm button |
| M12 | `bg-black/45…60` behind dialogs | `bg-overlay`, no blur |
| M13 | `text-[10px] text-[11px]`; `text-[13px] text-[15px]`; `text-lg` and larger; `rounded-[10px] rounded-xl` | `text-xs`; `text-sm`; see Sizes; `rounded-lg` |
| M14 | white, slate or black over a photo | `bg-scrim text-foreground`, in inline styles `hsl(var(--sidebar-background, <old value>) / 0.75)` |
| M15 | `outline-hidden`, `ring-0`, `hover:scale-125` | delete, the base focus rule and `hover:bg-accent` cover it |
| M16 | `border-input` on a button | `buttonClass`. It stays on text fields and selects |

### 7. Inventory

Counted in `R/` and `MV/` without tests: 169 fixed colors, 130 palette classes, 93 one-off sizes, 228 `ai-search` uses. Numbers are fixed colors / palette / one-off sizes / ai-search. A file not listed has none of these, but may still have `text-base` and larger.

| Step | Files |
|---|---|
| PD.1a | `styles.css` (6/0/0/18), `ui/input.tsx`, `ui/select.tsx` |
| PD.1b | `ToolbarIconButton` (2/2/1/0), `SidebarTree` (6/5/3/0), `DesktopFoldersSidebarPanel` (0/4/0/0), `lib/photo-pending-folder-tint` (1/5/1/0, sidebar half), `DesktopAppSidebar`, `DesktopSidebarAlbumsSection`, `insights/desktop-sidebar-insights-section`, `documents/desktop-sidebar-documents-section`, `MV/main-app-sidebar` (M5, M15) |
| PD.2a | `folder-ai-summary/`: `SummaryActionCard`, `SummaryPipelineCard` (0/0/1/0), `SplitStatusSummaryCard` (0/0/1/0), `SummaryGeoLocationCard` (0/0/1/0), `SummaryMediaCountCard` (0/0/1/0), `SummaryStatusPrimitives`, play menus |
| PD.2b | `DesktopFolderAiSummaryView` (0/5/0/0), `DesktopFolderAiSummaryTable` (3/1/3/0), `DesktopFolderFaceSummaryTable` (3/1/2/0), `DesktopFolderGeoSummaryTable` (3/1/2/0), `DesktopFolderQuickScanSummaryTable` (3/1/2/0), `DesktopFolderSpeechSummaryTable` (3/1/2/0), `DesktopFolderAiPipelineStatusCell` (1/2/6/0), `DesktopFolderAiFailedList` (0/0/1/0), `desktop-folder-speech-summary-table-row` (0/0/2/0), `desktop-folder-face-summary-table-row`, `folder-ai-summary/FaceDetectionStatusStack` (1/1/0/0), `folder-ai-summary/QuickScanFolderStatusCell` (0/1/2/0) |
| PD.3a | `DesktopFolderAiPipelineStrip` (15/1/10/0), `FolderMediaKindCountChip` (5/0/1/0), `lib/pipeline-mini-card-border` (6/2/0/0), `lib/photo-pending-folder-tint` (border half), `DesktopMainToolbar` (1/0/2/0), `DesktopMediaWorkspace` (1/0/0/0), `lib/media-pane-ui` (1/0/1/0), `DesktopMediaItemListRow`, `similar-images/desktop-similar-images-workspace`, `MV/grid/media-item-grid-card` (13/0/0/0), `MV/grid/media-item-star-rating` (7/0/0/0), `MV/grid/media-thumbnail-grid` (6/0/0/0), `MV/grid/reorder-drag-preview` (4/0/0/0), `MV/grid/media-item-list-row` |
| PD.3b | `SemanticSearchPanel` (3/0/2/37), `semantic-search-media-kind` (1/0/0/3), `semantic-search-person-groups-bar` (0/2/0/15), `semantic-search-person-tags-bar` (0/0/0/11), `QuickFiltersMenu` (7/8/10/0), `popover-menu`, `DesktopActionsMenu`, `FolderAnalysisMenuSection` (1/2/1/0), `FolderSpeechMenuRow` (1/1/1/0), `SidebarTreeFolderMenu`, `sidebar-tree-folder-menu-pages`, `SidebarAiAnalysisMenu`, `DesktopMediaItemActionsMenu` (0/16/1/0), `MV/grid/media-item-actions-menu` (9/0/0/0) |
| PD.4a | `DesktopPeopleSection`, `DesktopPeopleTagsListTab` (0/0/1/0), `PeopleTagsListHeader`, `PeopleTagsListAddRow`, `people-directory-row`, `people-directory-group-cell`, `people-tags-name-search-header` (0/0/0/6), `DesktopPeopleGroupsTab`, `DesktopPeopleWorkspace` (0/3/0/0), `DesktopFaceClusterGrid` (0/4/1/0), `FaceSelectionFooter` (0/0/1/0), `MV/people-face-workspace` (0/3/1/0), `MV/face-hover-photo-preview` (0/1/0/0) |
| PD.4b | `DesktopAlbumsWorkspace` (0/0/0/38), `DesktopAlbumsWorkspaceHeader` (4/0/0/0), `DesktopAlbumContentGrid` (0/2/0/0), `DesktopAlbumDetailPanel`, `DesktopAlbumCard`, `BestOfYearFiltersPanel` (0/0/0/22), `BestOfPersonPeopleFiltersPanel` (0/0/0/49), `SmartAlbumRatingFilterRow` (0/0/0/6), `lib/album-filter-active-styles` (0/10/0/1), `smart-albums/*` (0/2/0/0) |
| PD.4c | `documents/desktop-invoices-receipts-workspace` (0/4/0/0), `documents/invoice-receipt-documents-table` (0/2/1/0), `documents/invoice-receipt-filters-panel` (0/0/0/20), `insights/desktop-insight-library-pick-hub`, `duplicate-files/*` except its dialog (0/7/0/0), `MV/image-edit-suggestion-preview` (0/0/4/0), `-section` (0/0/3/0), `-suggestions-view` (0/0/1/0), `-suggestions-header` |
| PD.5a | `DesktopSettingsSection` (0/10/2/0), `settings/*`, `PipelineConcurrencySettings`, `MV/settings-controls` |
| PD.5b | `ConfirmActionDialog` (0/1/0/0), `PipelineBlockedDialog` (0/1/0/0), `RunPipelinesSheet` (0/5/0/0), `folder-ai-summary/PipelineOnboardingModal` (0/1/0/0), `folder-ai-summary/SpeechModelDownloadDialog`, `duplicate-files/DuplicateFilesDeleteConfirmDialog`, `tv-broadcast/TvBroadcastDialogs`, `guided-content/*` (0/1/0/0), `onboarding/*` (0/1/0/0), `startup/DatabaseStartupOverlay` |
| PD.5c | `DesktopProgressDock` (9/0/3/0), `progress-dock/ProgressDockHeader` (13/0/6/0), `PipelineBundleCard` (0/4/1/0), `PipelineQueueCards` (0/0/2/0), `cards/ProgressCardBody` (3/4/0/0), `cards/FaceClusteringCard` (0/1/0/0) |
| PD.6 | `MV/swiper-viewer` (7/0/0/0), `MV/viewer-styles` (8/0/0/0), `MV/swiper-viewer.css` (1/0/0/0), `MV/face-bounding-box-overlay` (11/0/0/0), `MV/photo-with-info-panel`, `MV/photo-info-tab-content`, `MV/viewer-info-panel-video`, `MV/face-tags-*`, `DesktopViewerInfoPanel` (0/1/0/0), `DesktopInfoSection` (0/0/6/0), `DesktopFaceTagsTabContent`, `DesktopMetadataTree`, `DesktopViewerInfoRatingRow` |
| PD.7 | `hooks/use-filtered-media-items` and `hooks/use-semantic-handlers` contain the word `ai-search-similarity`, which is no token. Leave them |

**Allowed fixed colors** (the only ones after PD.7):
- `MV/face-bounding-box-overlay`: blue and yellow boxes over photos. They mark a face on any picture.
- `MV/grid/media-item-star-rating`: the star yellow `#fbbf24`.
- Fallbacks in `hsl(var(--name, …))` in `MV/`, because the TV page has no variables.
- `electron/window.ts`.

### 8. Preview and confirmation

The user confirms **six main parts**, not every step (user, 2026-12-25): PD.1a+b theme and controls, PD.2a+b dashboard, PD.3a+b folder view, PD.4a+b+c people, albums and documents, PD.5a+b+c settings and dialogs, PD.6 photo viewer. The steps of one part are built one after another and stay uncommitted together. The lead shows one set of pairs for the part. After the confirmation there is one commit per part, `PD.<n>: <title>`. Where the list below says "step", read "part".

1. The implementer does the step and leaves it **uncommitted**. It runs the check, then `pnpm run test:visual:capture` with `EMK_VISUAL_OUT_DIR` set to `C:/EMK-Dev/worktrees/ai-media-library-shared-app-nav-visual/pd<step>` (for example `pd2a`).
2. At that time the worktree holds, uncommitted, exactly this step: code, tests and docs. Everything earlier is confirmed and committed. Nothing of a later step exists.
3. The lead shows the listed screens as pairs. "Before" is the folder of the last confirmed step. "After" is the new folder. Then the user looks at the running app: `pnpm start` in `apps/desktop-media`, with `EMK_DESKTOP_USER_DATA_PATH` set to `…-visual/profile`, so the user's real library data is not touched. The user can choose to use the real library.
4. The user confirms or rejects **each part** listed in the step.
5. A rejected part: first save the state with `git diff > <scratch>/pd<step>.patch`. Change only the files of that part, run the check, capture again, and show only that part again. To go back to the old look of a part, use `git restore <files of the part>`. Accepted parts stay in the worktree, uncommitted.
6. When all parts are accepted: one commit `PD.x: <title>`, and the capture folder becomes the next "before".

A question that comes up in a preview and changes a token goes into this file under Design before the change.

Captures live outside git. The unlisted screens are compared by the lead, to find changes nobody planned.

### 9. Choices

Decided by the user on 2026-12-25: **D1 green "Done" with a small red count**, D2 keep all three, and **six previews** (see section 8). D3 to D7 are shown in the previews with the first option and can be changed there.

| # | Question | Option in this plan | Other option | Step |
|---|---|---|---|---|
| D1 | A finished run where some files failed | Red "3 failed", as in the mockup | Green "Done" with a small red count | PD.1b |
| D2 | Setting "Image analysis pending" offers red, amber, green | Keep all three | Drop red, since red means failure | PD.1b |
| D3 | Word on the job button | Always "Run", also "Queued" and "Running" | A word per state, like "Continue" or "Retry failed" | PD.2a |
| D4 | Dashboard card layout | Small cards side by side, as in the mockup | Wide cards as today, with smaller icons | PD.2a |
| D5 | Edge of text fields | Lighter gray `#70747d` | The approved line `#313338`, hard to see | PD.1a |
| D6 | Year number on a Best of Year card, slide titles in help | Stay larger than 16px | Shrink like all other titles | PD.4b, PD.5b |
| D7 | Face boxes and stars on photos | Keep their own blue and yellow | Use the theme colors | PD.6 |

## Steps

### [x] PD.0a Capture folder states and small windows

No visual change, no preview.

- Files:
  - `apps/desktop-media/tests/e2e/fixtures/visual-capture.ts`: `captureScreen` gets `size?: { width: number; height: number }` in its options. It wins over `tall`. Export `SMALL_VIEWPORT = { width: 1024, height: 720 }`. The viewport goes back to `VISUAL_VIEWPORT` afterwards, as today.
  - `apps/desktop-media/tests/visual/visual-library.ts` (new): `createVisualLibrary(): VisualLibrary` and `interface VisualLibrary { root: string; done: string; inProgress: string; failed: string; notStarted: string; photoWaiting: string; longName: string }`. It deletes and creates the fixed folder `<os.tmpdir()>/emk-visual/Family archive`, so paths are the same in every run, and copies the committed photos of `test-assets/e2e-photos` into six subfolders: `2023 Winter`, `2024 Lake district`, `2025 Alps and coast`, `2026 Scanned prints`, `Camera imports`, and a name of 110 characters with spaces. Each gets 4 photos. Two subfolders get one identical photo, for the duplicates screen.
  - `apps/desktop-media/tests/visual/mock-folder-states.ts` (new): `mockFolderStates(electronApp: ElectronApplication, library: VisualLibrary): Promise<void>`. In `electronApp.evaluate` it replaces handlers with `ipcMain.removeHandler` and `ipcMain.handle`, as the people test does today. Channels: `media:get-folder-ai-coverage`, `media:get-folder-ai-rollups-batch`, `media:get-folder-ai-summary-cache` (returns `null`), `media:save-folder-ai-summary-cache` (returns `null`), `media:start-folder-ai-summary-stream`, `media:start-folder-face-summary-stream`, `media:start-folder-speech-summary-stream`, `media:get-folder-ai-failed-files`, `media:get-folder-ai-wrongly-rotated-images`. The three stream handlers return the row specs and then send one `row` event for each and a `done` event on `media:folder-ai-summary-stream-progress`, `media:folder-face-summary-progress` and `media:folder-speech-summary-progress`. Row ids and types are in `src/shared/ipc.ts` (`FOLDER_FACE_SUMMARY_STREAM_ROW_IDS`, `folderFaceSummarySubfolderRowId`, `FolderFaceSummary`).
  - States, as whole reports with 148 photos and 2 videos: `done` all complete. `inProgress` search done, faces 92 of 148, analysis 0. `failed` everything processed, search 3 failed, rotation 2 failed. `notStarted` all 0. `photoWaiting` search and faces done, analysis 40 of 148. `longName` like `inProgress`. The root: search done, faces 62%, analysis not started, rotation done with 6 wrongly rotated, speech 1 of 2 done, geo 80 of 148 with GPS and 60 of 80 done.
  - `apps/desktop-media/tests/visual/capture-states.spec.ts` (new), same helpers as `capture-screens.spec.ts`. Move the helpers both files need into `tests/visual/capture-helpers.ts`. The file list of `test:visual:capture` in `package.json` becomes both specs.
- New screens (36 to 40 tall):

| Name | Content |
|---|---|
| `34-tree-states` | tree open, all six subfolders, folder `inProgress` selected |
| `35-strip-failed` | folder `failed` selected |
| `36-dashboard-states` | dashboard of the root, Summary, face card with details open |
| `37-subfolders-states`, `38-face-states`, `39-speech-states`, `40-geo-states` | the four other tabs |
| `41-failed-list` | list of failed files, two items |
| `42-dashboard-1024`, `43-subfolders-1024`, `44-face-1024` | 1024x720. 43 and 44 scrolled down 200px and fully right |
| `45-folders-1024`, `46-settings-1024`, `47-people-1024` | 1024x720. People with 3 persons |

- `waitForPipelineStrip` waits for `.text-destructive`. Leave it here. PD.3a changes it.
- Tests: the specs themselves. Add a case to `tests/e2e/fixtures/visual-breakage.test.ts` only if that file changes.
- Docs: `apps/desktop-media/AGENTS.md`, the section about the visual suite: the new spec, the fixed folder, the small size.
- Acceptance: check passes. Two runs into two folders and `test:visual:compare` show no style difference. By hand: look at every new picture. No spinner, no placeholder text, and the states match the list.
- Parallel: no

### [x] PD.0b Capture the other screens

No visual change, no preview.

- Files: `apps/desktop-media/tests/visual/capture-more-screens.spec.ts` (new), added to `test:visual:capture` in `package.json`. It uses the helpers, the library and the mocks of PD.0a. Faces, documents and rotation items come from replaced handlers, as in PD.0a.
- New screens:

| Name | Content |
|---|---|
| `48-documents-rows` | `media:count-invoice-receipt-documents` returns 12, `media:list-invoice-receipt-documents` returns 12 rows, two without a total |
| `49-rotation-review` | 6 items |
| `50-duplicates-found` | real scan of the visual library |
| `51-dock-states` | one running, two queued and one failed bundle through `e2ePushQueueSnapshot` |
| `52-focus-sidebar`, `53-focus-tree-row`, `54-focus-card-button`, `55-focus-tab` | the element focused with the keyboard |
| `56-pipeline-help`, `57-people-help`, `58-models-sheet` | help dialogs |
| `59-viewer-face-selected` | face tags tab with one mocked face |
| `60-album-with-items`, `61-smart-album-filters` | album with 3 photos, Best of person filters open |

- Tests: the spec itself.
- Docs: none beyond PD.0a.
- Acceptance: check passes, two runs show no style difference. The complete baseline (screens 01 to 61) is in `…-visual/pd0`, made from the commit of this step. By hand: look at every new picture.
- Parallel: no

### [x] PD.1a Theme: colors, text size, focus

- Files:
  - `R/styles.css`: tokens (Design 1) and base rules (Design 2). Keep the order of the file and the comment above `:root`. Rewrite that comment: the values are this app's own, not those of web-media.
  - `RC/ui/input.tsx`, `RC/ui/select.tsx`: `text-sm`, `border-input bg-background`, delete `outline-hidden` and the `focus-visible:ring-*` and `focus-visible:border-ring` classes. In `select.tsx` the inline `backgroundColor` stays, without its fallback value.
  - `apps/desktop-media/electron/window.ts`: background color.
- Tests: `R/lib/theme-contrast.test.ts` (new). It reads `styles.css` with `fs`, parses the triples of `:root`, computes the ratios, and expects:
  - ≥ 4.5: `foreground`, `muted-foreground`, `highlight`, `success`, `warning`, `destructive-text` on `background`, `sidebar-background`, `card`, `accent`, and on the 14% tint over `background` and `card`. `primary-foreground` on `primary`, `destructive-foreground` on `destructive`, `background` on `highlight`.
  - ≥ 3: `input` and `ring` on `background`, `sidebar-background`, `card`, `accent`. `highlight`, `success`, `warning`, `destructive-text` on `border`.
  - every variable used in `hsl(var(--x))` in the file has a value, except `chart-1` to `chart-5`.
- Docs: `apps/desktop-media/AGENTS.md` (Styling): the token table in short form, "one rule for the blue", the three text sizes. `CLAUDE.md` (Styling) and `.cursor/rules/desktop-media.mdc`, `.cursor/rules/project-rules.mdc`: the token list, with `highlight`, `tint`, `success`, `warning`.
- Preview: `03-folders-grid`, `07-ai-search`, `19-people-list`, `31-settings`, `36-dashboard-states`, `52-focus-sidebar`. **Parts**: (1) surfaces and text colors, (2) blue and status colors, (3) text size, (4) focus mark. Tell the user before: cards, the status strip, table headers, some menus and the dock still have old blue surfaces, big icons and red marks. They change in the next steps.
- Acceptance: check passes. No picture has unreadable or overlapping text. By hand: Tab through the folder view, every stop shows a blue outline, except the buttons that PD.1b and later steps list under M15. Open the TV page (`dist-renderer/tv.html`): it looks as before.
- Parallel: no

### [x] PD.1b Controls, status colors and the old sidebar

- Files:
  - New: `R/lib/work-status.ts`, `RC/ui/button-class.ts`, `RC/ui/tab-list.tsx`, `RC/ui/page-header.tsx`, `RC/ui/notice.tsx`, `RC/ui/progress-bar.tsx`, `RC/ui/status-dot.tsx`, `RC/ui/data-table.ts` (Design 4 and 5). `R/lib/ui-text.ts`: the five status words.
  - `RC/ToolbarIconButton.tsx`: `buttonClass({ variant: "ghost", size: "icon", selected: isActive })`, badge per M7 with `text-xs`, 16px high.
  - `RC/SidebarTree.tsx`: icon colors through `rollupWorkStatus`, spinner `text-primary`, selected row `bg-tint`, "More" cell `bg-sidebar` (selected `bg-tint`) without the shadow. The "More" button is hidden with `opacity-0 pointer-events-none`. Show it also with `focus-within` on the row, so keyboard users see it.
  - `R/lib/photo-pending-folder-tint.ts`: `photoPendingTintToSquareClass` returns `text-destructive`, `text-warning`, `text-success`.
  - `RC/DesktopFoldersSidebarPanel.tsx`: the amber "add folder" button becomes `buttonClass({ variant: "secondary" })`.
  - `RC/DesktopAppSidebar.tsx`, `RC/DesktopSidebarAlbumsSection.tsx`, `RC/insights/desktop-sidebar-insights-section.tsx`, `RC/documents/desktop-sidebar-documents-section.tsx`, `MV/main-app-sidebar.tsx`: M5 and M15 only. The aside gets `bg-sidebar`. The split header button in `main-app-sidebar.tsx` is inside `overflow-hidden`, so it gets `focus-visible:-outline-offset-2`. Sizes, order and structure do not change.
- Tests:
  - New, next to each file: `work-status.test.ts` (every rule of `pipelineWorkStatus` in order, `doneCount + failedCount` above the total, one failed file with work left is `inProgress`, all failed is `failed`, some failed with nothing left is `done`, `failedCountLabel` for 0 and 3, speech without search is `attention`, every rollup, every label), `button-class.test.ts` (default, each variant, `selected`, `className` wins), `tab-list.test.tsx` (roles, `aria-selected`, click calls `onChange` once), `page-header.test.tsx` (level 1 and 2), `progress-bar.test.tsx` (-5, 0, 0.5, 50, 120), `status-dot.test.tsx`, `notice.test.tsx` (`role="alert"` only for `failed`).
  - Change: `photo-pending-folder-tint.test.ts` (square classes), `main-app-sidebar.test.tsx` lines 40 to 68 and `DesktopSidebarAlbumsSection.test.tsx` lines 206 and 207 (`bg-tint` instead of `border-primary bg-primary/10`).
- Docs: `apps/desktop-media/AGENTS.md`: list the primitives and when to use them. `docs/PRODUCT-FEATURES/01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md` lines 202 and 212: not started is gray, in progress blue, done green.
- Preview: `34-tree-states`, `02-empty`, `09-sidebar-collapsed`, `45-folders-1024`, `52-focus-sidebar`, `53-focus-tree-row`. **Parts**: (1) folder status marks, (2) selected row and active section, (3) toolbar buttons.
- Acceptance: check passes, `sidebar-navigation.spec.ts` unchanged. By hand: the Collapse button, the "+" buttons and the section headers show the focus mark. Tab to a tree row, "More" appears and opens with Enter. Set "Image analysis pending" to each of its three colors, the icon follows.
- Parallel: no

### [x] PD.2a Dashboard cards

**Added by the user on 2026-12-25: the old dashboard stays as a choice.** Setting "Dashboard layout": "Compact cards" (PD.2, default) or "Classic" (the look before PD.2, in `RC/folder-ai-summary-classic/`). Both draw the same model of `R/hooks/use-folder-ai-summary-view-model.ts`. PD.3 to PF must keep Classic working and must not restyle it. The captures `62-dashboard-classic` and `63-subfolders-classic` show it.

- Files:
  - `RC/folder-ai-summary/SummaryActionCard.tsx`: new layout and props.
    ```ts
    { icon: LucideIcon; title: string; status: WorkStatus; statusLabel: string; loading?: boolean;
      progressPercent?: number; children?: ReactNode; actionSlot?: ReactNode; headerSlot?: ReactNode;
      headerMode?: "info" | "settings"; titleAction?: ReactNode; onInfoClick?: () => void;
      onViewClick?: () => void; viewTitle?: string; wide?: boolean }
    ```
    `<section data-status={loading ? "loading" : status}>`, `flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5`, with `wide` also `col-span-full max-w-3xl`. The two wide cards (faces, speech) are alone in their section, so nothing sits beside them. Row 1: icon 16px muted, `h3` `text-sm font-semibold`, `titleAction`, then right-aligned the status word `text-xs` in `workStatusTextClass`, with a 14px check for `done`, or `PendingSpinner` while loading. Then `children` in `text-sm text-muted-foreground`. Then `ProgressBar`, when `progressPercent` is set and the status is neither `empty` nor `notStarted`. Last row, at the bottom (`mt-auto`): `actionSlot`, the settings menu or info button next to it, and the "view results" button at the right end. Without any action the row is not rendered. The card border never carries the status.
  - `RC/folder-ai-summary/JobActionButton.tsx` (new): `JobActionButton(props: { ariaLabel: string; title: string; state: "idle" | "queued" | "running"; disabled?: boolean; menuOpen?: boolean; onClick: () => void }): ReactElement`. `buttonClass({ variant: "secondary" })`, 14px icon and a visible word: `Play` "Run", `Hourglass` "Queued", `Loader2` "Running". `menuOpen` defined adds `aria-haspopup="menu"`, `aria-expanded` and a `ChevronDown`. New texts `jobRun`, `jobQueued`, `jobRunning`.
  - Use it in `SummaryPipelineCard`, `SummaryGeoLocationCard`, `FaceDetectionPlayMenu`, `SpeechPlayMenu`, `FolderTreeScanPlayMenu`. Titles and `aria-label`s stay, because tests and screen readers use them. One changes: `FaceDetectionPlayMenu` gets the `aria-label` "Run face detection" (new text `faceDetectionRun`), since the name must contain the visible word. `FolderTreeScanPlayMenu` loses `playToneClass`, the play menus lose `tone`.
  - `RC/folder-ai-summary/SummaryGeoLocationCard.tsx`: use `SummaryActionCard`. Keep both rows ("Files with GPS", "Location extracted"). The first bar gets `status="empty"` (gray).
  - `RC/folder-ai-summary/SummaryMediaCountCard.tsx`: the two count cards become one-row cards: 16px icon, label `text-sm text-muted-foreground`, number `text-base font-semibold tabular-nums` at the right. Move `LastDataScanCard` into its own file `LastDataScanCard.tsx`. The file has two components.
  - `SplitStatusSummaryCard.tsx`: remove `primaryMark`, `primaryStatus`, `primaryCaption`. Take `status`, `statusLabel`. Always `wide`.
  - `FaceDetectionSummaryCard.tsx`, `FaceDetectionKindLines.tsx`: two equal columns, Images and Videos. Each has its title with a 16px icon, its own status word, its bar and its lines. The card word is the combined status without a percent. `SpeechSummaryCard.tsx`: `wide`, and its wrapper uses the same grid as the other sections.
  - `SummaryPipelineCard.tsx`: new prop `wide?: boolean`. It passes `pipelineWorkStatus(pipeline)`, the label with `formatCoveragePercent(processed, totalImages)`, and that share as `progressPercent`. The count under the old percent goes away, because the lines show the same numbers.
  - `summary-card-formatters.ts`: delete `statusTone`, `toneText`, `toneBorder`. `folderScanCardTone` → `folderScanWorkStatus(input): WorkStatus`: loading or no quick scan `empty`; nothing left `attention` if outdated, else `done`; `filesCovered <= 0` `notStarted`; `addedChanged > 0` `attention`; else `inProgress`. `combineSummaryTones` → `combineWorkStatuses(left, right, mode)`: `empty` is ignored, one real column wins. `primary` is the left one. `worst` is the first of `failed`, `notStarted`, `inProgress`, `attention`, `done`. `balanced`: equal → that one; both processed (`failed`, `attention`, `done`) → `attention` if one is, else `done` (`failed` only when both columns failed, by the decision that a job with some failed files is done with a red count); otherwise `inProgress`. `combinedGeoTone` has no user outside its test: delete it. Delete `summary-card-types.ts`.
  - Delete `SummaryStatusGlyph.tsx`, `SummaryCardStatusStack.tsx`, and in `SummaryStatusPrimitives.tsx` everything except `PendingSpinner`. `SummaryStatusLines.tsx`: `tone` → `status`. "To analyze" is shown for `notStarted` and `inProgress` in normal text color, "Failed" in `text-destructive`, issues in `text-warning`. `speech-coverage-items.ts` keeps `text-warning`.
  - `SummaryCardSettingsMenu.tsx`, `SummaryCardDetailToggle.tsx`: `buttonClass({ variant: "ghost", size: "icon" })`, 16px icons. Delete `summaryCardActionButtonClass`.
  - `DesktopFolderAiSummaryDashboard.tsx`: `SummaryCardGroup` becomes `grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))]`. Section headings, their order and the cards stay.
  - `RC/DesktopFolderGeoSummaryTable.tsx`: only the import of the removed functions, now `pipelineWorkStatus` and `workStatusTextClass`.
- Tests:
  - Rewrite `summary-card-formatters.test.ts` (all branches above, both orders of left and right), `SummaryStatusLines.test.tsx`, `SummaryPipelineCard.test.tsx:86`, `SummaryMediaCountCard.test.tsx` lines 71, 210, 234, 235, 261, 301, 302 (assert `data-status` and the word, not the class), `FaceDetectionKindLines.test.tsx`, `FaceDetectionSummaryCard.test.tsx`. Delete the tests of deleted files.
  - New `JobActionButton.test.tsx`: word per state, `aria-label`, disabled, menu attributes. New `SummaryActionCard.test.tsx`: no action row without actions, `data-status`, no bar for `notStarted`.
  - E2E: `folder-ai-summary.spec.ts:97` → `toHaveAttribute("data-status", "done")`. `video-speech-to-text.spec.ts:561-562` → `data-status` is `failed`; its title says "red card", change it to "shows a failed card, not done". The "Face detection" buttons in the E2E files belong to the actions menu and stay.
- Docs: `docs/PRODUCT-FEATURES/08-insights-and-library-health/01-folder-ai-analysis-dashboard/`: `business-rules.md` BR-6, BR-7, BR-15, `configuration.md`, `README.md` 36 to 40, `ux-screens.md` 14, 29 to 31, 40 to 47. Same folder's parent: `README.md` 87, `04-failed-files-and-folder-status.md` 34, 35, 72, 107, 128, 140, 141. New rule: not started gray, in progress blue, needs attention amber, failed red, done green. A folder where every file failed is "failed", never done.
- Preview: `36-dashboard-states`, `13-summary`, `42-dashboard-1024`, `54-focus-card-button`. **Parts**: (1) card layout and size, (2) status words, colors and bars, (3) the job button with its settings, (4) the face card.
- Acceptance: check passes. At 1024x720 no card is wider than the page. By hand: start and cancel a search index job: "Run", "Queued" or "Running" follow. Switch the "Card status color" menu of the face card, the word changes.
- Parallel: no

### [x] PD.2b Dashboard title bar, tabs and tables

- Files:
  - `RC/DesktopFolderAiSummaryView.tsx` (988 lines): use `TabList` twice and delete `SummaryTabs`, `iconBtnClass` and the nested tab markup. Move the title bar to `RC/folder-ai-summary/SummaryTitleBar.tsx`: `SummaryTitleBar(props: { title: string; folderPath: string; updatedText: string | null; updatedHint: string; refreshing: boolean; refreshDisabled: boolean; onRefresh: () => void; onClose: () => void; tabs?: ReactNode; barRef: Ref<HTMLDivElement> }): ReactElement`. Title 16px, path `text-xs`. Red text → `Notice tone="failed"`. The file stays above 300 lines. Splitting its data loading is not part of this phase.
  - **Fix of the rows visible beside the title bar.** The bar is as wide as the page, but a wide table scrolls the whole page sideways. In `RC/DesktopMediaWorkspace.tsx` the scrolling `div` around the dashboard gets the attribute `data-scroll-pane`. The layout effect that measures the bar moves to `R/hooks/use-sticky-bar-metrics.ts`: `useStickyBarMetrics(barRef: RefObject<HTMLDivElement | null>): { barHeightPx: number; paneWidthPx: number | null }`. One `ResizeObserver` watches the bar and `bar.closest("[data-scroll-pane]")`, and the width is the pane's `clientWidth`, without the scrollbar. The view sets `--folder-ai-sticky-stack-offset` as today and `--folder-ai-pane-width` (`100%` while the width is `null`). The root `div` of the view becomes `w-full min-w-min max-w-screen-2xl`, so it grows with the table. The bar gets `-mx-5 bg-background px-5` (no blur, no transparency), so it covers that whole width. Its content is wrapped in `sticky left-5 w-[calc(var(--folder-ai-pane-width)-2.5rem)] max-w-full`, so title, buttons and tabs stay in view. Everything outside a table (summary cards, notices, failed-list header) gets the same width class.
  - Five tables `DesktopFolder{Ai,Face,Geo,QuickScan,Speech}SummaryTable.tsx` with their row files: classes from `ui/data-table.ts`, delete the copied `headerClass`. Sticky head cells add `sticky z-[2] [top:calc(var(--folder-ai-sticky-stack-offset,88px)_-_1px)]`, exported from `ui/data-table.ts` as `dataTableStickyHeadCellClass`. "This folder" row `bg-tint`. The "Subfolders" band is a normal muted `text-xs font-semibold` row. The folder name cell gets `max-w-72 [overflow-wrap:anywhere]`. Count columns are right-aligned, status columns left-aligned.
  - `RC/DesktopFolderAiPipelineStatusCell.tsx`, `RC/folder-ai-summary/FaceDetectionStatusStack.tsx`, `RC/folder-ai-summary/QuickScanFolderStatusCell.tsx`: one line with 16px check or the word from `workStatusLabel`, in `workStatusTextClass(pipelineWorkStatus(…))`. The run button is `buttonClass({ size: "iconSm" })`. The failed count is a red "2 failed" beside the word, `text-xs`, with `data-failed-count`. The titles and the `aria-label` of its button stay.
  - `RC/DesktopFolderAiFailedList.tsx`: same table frame.
- Tests: `QuickScanFolderStatusCell.test.tsx`, and unit tests of the tables that check a class. New `DesktopFolderAiPipelineStatusCell.test.tsx`: not started shows "Not started", in progress the percent, all processed with 2 failed shows "Done" and a red "2 failed", all failed shows "All failed". New E2E case in `folder-ai-summary.spec.ts`: 1024x720, a subfolder name of 110 characters, tab "Subfolders", scroll the page fully right and down 200px. The title bar's left edge is ≤ the pane's and its right edge ≥ the pane's, the "Refresh" button is inside the pane, and the head cell starts where the bar ends (±1px).
- Docs: none beyond PD.2a.
- Preview: `37-subfolders-states`, `38-face-states`, `39-speech-states`, `40-geo-states`, `41-failed-list`, `43-subfolders-1024`, `44-face-1024`, `55-focus-tab`. **Parts**: (1) title and tabs, (2) tables, (3) small window.
- Acceptance: check passes, the new E2E case fails on the commit before this step. By hand: 1024x720, scroll in all four table tabs in both directions, nothing shows beside or above the bar. A window of 2560px.
- Parallel: no

### [x] PD.3a Folder view: header, status strip, grid and list

**Added by the user on 2026-12-25: the tree counts failed files like the dashboard.** `getFolderAiRollupsForPaths` in `electron/db/folder-ai-coverage.ts` passes 0 failed files today, so a folder with one failed file never turns green. Use the same done and failed conditions as `getFolderAiCoverage` for face detection (photos and videos), AI search and image analysis. New rollup value `failed` in `FolderAiSidebarRollup`, only when every file of all three jobs was tried and none succeeded. A folder where everything was tried and some files failed is `all_done`. The setting for pending image analysis keeps working. `failed` shows a red mark that differs in shape too, and the tooltip names failed files. Unit tests for each case, the SQL cases on a real database, and the product doc of the folder tree (BR-9).


- Files:
  - `RC/DesktopMainToolbar.tsx`: `header.panel-header` keeps its classes `panel-header` and becomes a column. **Row 1**: the folder path left (`text-xs text-muted-foreground truncate`, `title` with the full path), the action buttons right. **Row 2**: the status strip, and the filter count at its end. P5.1 deletes row 1 and nothing else.
  - `RC/DesktopFolderAiPipelineStrip.tsx`: one line of text instead of boxes, `flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground`: videos and photos count, then for each of the three pipelines `StatusDot`, name and value ("Face detection 62%", "Image analysis not started", "AI search index" with a visually hidden "done", followed by a red "3 failed" when files failed), then `Dashboard` as `buttonClass({ size: "sm", className: "ml-auto" })` with its 14px icon, then the refresh button `ghost`, `iconSm`. Each pipeline entry is a `span` with `data-status`. While loading, a 14px spinner replaces the dot. `aria-label`, `aria-busy` and all titles stay. `formatPartialPercent` and `EMPTY_PIPELINE` stay.
  - `RC/FolderMediaKindCountChip.tsx`: 16px icon, bold number and the word "photos" or "videos" (singular for 1), as text when it is not a filter, otherwise `buttonClass({ variant: "ghost", size: "sm", selected })`.
  - `R/lib/pipeline-mini-card-border.ts` → `R/lib/pipeline-strip-status.ts`: `photoStripStatus(coverage: FolderAiCoverageReport, tint: PhotoPendingFolderIconTint): WorkStatus`. Not processed and tint `green` → `notStarted` (never urgent, as today). Only the analysis is open (faces and search `done`) → tint `red` → `failed`, `amber` → `attention`. Otherwise `pipelineWorkStatus(coverage.photo)`. Only the dot takes this color. The value text always comes from the counts. Delete `photoPendingTintToBorderClass`.
  - `RC/DesktopMediaWorkspace.tsx`, `R/lib/media-pane-ui.ts`: M3, M8, M13, main button through `buttonClass`. The class name `empty-state` stays.
  - `RC/DesktopMediaItemListRow.tsx`, `RC/similar-images/desktop-similar-images-workspace.tsx`: tokens, `PageHeader level={2}`, view toggle through `buttonClass({ selected })`.
  - `MV/grid/media-item-grid-card.tsx`, `media-thumbnail-grid.tsx`, `reorder-drag-preview.ts`, `media-item-star-rating.tsx`, `media-item-list-row.tsx`: inline colors → variables with today's value as fallback. Card surface `--card`, line `--border`, missing picture `--accent`, text `--foreground`, badges over photos per M14, drop marker `--highlight`. The star keeps `#fbbf24`. "Remove rating" uses `--destructive-text`. The grid gap, card size and what a card shows stay.
- Tests: `pipeline-mini-card-border.test.ts` → `pipeline-strip-status.test.ts` (tint red, amber, green, each with only the analysis open, with other work open, and finished). `photo-pending-folder-tint.test.ts`: drop the border cases. `reorder-drag-preview.test.ts:48` expects "255" in the border: expect `--foreground`. New `DesktopFolderAiPipelineStrip.test.tsx`: words per status, `data-status`, no pipelines without photos. Capture suite: `waitForPipelineStrip` waits for `[data-status="notStarted"]`, and the mocked rollup of the `failed` folder becomes `all_done`. `folder-browsing.spec.ts` lines 39, 50 and 90 stay green unchanged.
- Docs: `01-library-roots-and-folder-tree.md` where it describes the chips, `08…/01-folder-ai-analysis-dashboard/configuration.md` where it describes the strip (it does not, so the text is in `08…/04-failed-files-and-folder-status.md` and `02-folder-media-browsing.md`).
- Preview: `03-folders-grid`, `04-folders-list`, `34-tree-states` (its "2026 Scanned prints" has some failed files), `35-strip-failed`, `67-tree-all-failed` (new, one folder where every file failed), `45-folders-1024`. **Parts**: (1) header and status strip, (2) grid, (3) list. Tell the user that the path row goes away in P5, when the top bar shows the folder name.
- Acceptance: check passes, `folder-browsing`, `quick-filters` and `similar` specs pass. By hand: the photo and video filter in a mixed folder, drag to reorder in an album, a photo with a white background: rating and badges are readable. TV page unchanged.
- Parallel: no

### [x] PD.3b AI search, quick filters and menus

- Files: all of PD.3b in the inventory.
  - First copy `RC/popover-menu.tsx` to `RC/folder-ai-summary-classic/`, for the menus of the classic dashboard, so they keep their look.
  - `RC/popover-menu.tsx`: `POPOVER_MENU_ICON_SIZE = 16`, icon box 16px, `rounded-lg`, items `py-1.5`, group labels without uppercase, checked marks `text-primary`.
  - `RC/SemanticSearchPanel.tsx`, `RC/semantic-search-*.tsx`: M1. Search field `border-input`, chips `buttonClass({ size: "sm", selected })`, "Search" is the one main button.
  - `RC/QuickFiltersMenu.tsx`: M2 to M7, M13. "OR/AND" is a pair of `buttonClass({ size: "sm", selected })`. "Clear all filters" is `ghost`, `sm`.
  - `RC/DesktopMediaItemActionsMenu.tsx`: the slate palette → menu tokens. `MV/grid/media-item-actions-menu.tsx`: inline colors → variables with fallback. The dots button sits on the photo (M14).
  - `RC/DesktopActionsMenu.tsx`, `FolderAnalysisMenuSection.tsx`, `FolderSpeechMenuRow.tsx`, `SidebarTreeFolderMenu`, `SidebarAiAnalysisMenu`: tokens, run buttons `iconSm`. The classes `desktop-actions-menu`, `photo-ai-row`, `analysis-header-actions` stay. Tests use them.
- Tests: change unit tests that check a replaced class. No new logic. Names and titles of all buttons stay.
- Docs: `docs/PRODUCT-FEATURES/05-search-and-discovery/04-keyword-reranking.md`, only if its color words describe a changed part.
- Preview: `07-ai-search`, `05-quick-filters`, `06-more-actions`, `08-folder-menu`, and the photo menu (add it to the captures as `66-photo-menu`, 62 to 65 show the classic dashboard). **Parts**: (1) AI search, (2) quick filters, (3) menus.
- Acceptance: check passes, `quick-filters`, `semantic-search`, `analysis-trigger` specs pass. By hand: 1024x720, no menu leaves the window. Every menu entry shows the focus mark inside the menu.
- Parallel: no

**Rule from the user (2026-12-25), for every later step:** keep the UI clean and do not overload it with labels. In compact rows leave out words that an icon or a number already explains (keep them as tooltip and for screen readers), and let a clear mark stand alone: an empty circle means "not started", without a word or a dash. Marks are large enough to match the icons beside them (16px dots). Do not shrink large icons that stand for the content of a card or row (duplicates: 56px, folder status row: 24px): the user asked twice to have them back. In the folder status row the icons are 24px without the words "photos" and "videos".

### [x] PD.4a People

- Files: all of PD.4a in the inventory.
  - `RC/DesktopPeopleSection.tsx`: `TabList` with the label "People views". This fixes the four separate boxes with a square underline, which come from the global button rule.
  - Four titles → `PageHeader` (`PeopleTagsListHeader`, `DesktopPeopleGroupsTab`, `DesktopFaceClusterGrid`, and `MV/people-face-workspace` with `pageTitleClass`). They stay `h1`.
  - The people list: head row like `dataTableHeadCellClass`, rows `hover:bg-accent`, save, cancel and delete buttons `iconSm` (`danger` for delete). No initials badges, they only repeat the name.
  - `DesktopPeopleWorkspace`: green → `text-success` with `border-success`. Face cards: selected `border-primary bg-tint`.
  - `DesktopFaceClusterGrid` (1338 lines): only classes, plus the header through `PageHeader`.
  - `MV/ui-classes.ts` (new, Design 5).
- Tests: unit tests with replaced classes. E2E and captures: `people-module.spec.ts` lines 18 and 35 and the tab loop of `capture-screens.spec.ts` change the role from `button` to `tab`. Search `tests/` for the four tab names, also in `navigation-rules-*.spec.ts`. The sidebar button "People" stays a button.
- Docs: `docs/PRODUCT-FEATURES/04-people-and-faces/03-untagged-face-grouping.md`, only if it names a changed color. `packages/media-viewer/AGENTS.md`: tokens only, variables with fallback in viewer files, `ui-classes.ts`. `apps/desktop-media/AGENTS.md` says shared components stay free of Tailwind, the package's own rules say the opposite and the code uses it. Correct the first.
- Preview: `19-people-list`, `18-people-add`, `20-people-edit`, `22-people-tagged`, `23-people-untagged`, `24-people-groups`, `47-people-1024`. **Parts**: (1) tabs and title, (2) list and editing, (3) faces.
- Acceptance: check passes, specs with `people` or `face` in the name pass. By hand with real faces: select, tag, reject, hover preview.
- Parallel: no

### [x] PD.4b Albums and smart albums

- Files: all of PD.4b in the inventory.
  - `DesktopAlbumsWorkspaceHeader`: `PageHeader` for the four titles, `ToolbarIconButton` for its own copies.
  - The three filter panels: M1, chips `buttonClass({ size: "sm", selected })`. `lib/album-filter-active-styles.ts`: an active filter is a selection, so amber becomes `border-primary bg-tint`.
  - `smart-albums/*`: the year/area bar → `TabList`. The area/city bar switches several levels on and off at once, so it is not a tab list and uses `buttonClass({ size: "sm", selected })` with `aria-pressed`. The year number on a Best of Year card stays large (`text-5xl`), because it is the content of the card, on `bg-scrim`.
  - `DesktopAlbumCard`: selected `border-primary bg-tint`, no ring.
- Tests: `DesktopAlbumCard.test.tsx:58` stays (`border-primary`). `DesktopAlbumContentGrid.test.tsx:177` → `text-warning`. Tests that find a smart album bar entry by role `button` → `tab`.
- Docs: `docs/PRODUCT-FEATURES/06-albums/02-smart-albums.md`: active filters are blue, if it names amber.
- Preview: `25-albums`, `26-album-detail`, `60-album-with-items`, `27-smart-album-year`, `61-smart-album-filters`. **Parts**: (1) album pages, (2) smart albums and filters.
- Acceptance: check passes, specs with `album` in the name pass. By hand: create, rename, delete an album. Set and clear every filter of Best of person.
- Parallel: no

### [x] PD.4c Documents, Insights, duplicates, rotation review

- Files: all of PD.4c in the inventory.
  - Documents: `PageHeader`, `Notice tone="attention"` for the amber banner with a gap to the table, `data-table` classes, totals right-aligned, filters per M1.
  - Insights hub: `PageHeader`, library buttons as cards with `hover:bg-accent`.
  - Duplicates: `PageHeader` (it stays `h1`), counts `text-base font-semibold` instead of 24 to 30px, the "By folder / By file" control `buttonClass({ size: "sm", selected })`, tables with `data-table`.
  - Rotation review (`MV/image-edit-suggestion*`): tokens and sizes. "Rotate", flip and crop are toggles, so they show the selection (`bg-tint`). "Save" is the main button, one per photo card.
- Tests: unit tests with replaced classes. The headings used by E2E keep their level and text.
- Docs: `07-documents/01-invoices-and-receipts.md`, `07-documents/README.md`, `08…/02-duplicate-files/`: only lines that name a changed color. Amber notices stay amber.
- Preview: `28-documents`, `48-documents-rows`, `29-insights-hub`, `30-duplicates`, `50-duplicates-found`, `49-rotation-review`. **Parts**: (1) documents, (2) Insights and duplicates, (3) rotation review.
- Acceptance: check passes, specs for documents, duplicates and image edit suggestions pass. By hand: 1024x720 on the documents table.
- Parallel: no

### [x] PD.5a Settings

- Files:
  - `MV/settings-controls.tsx`: `accent-stripe` becomes a flat box without a stripe: `rounded-md border border-border bg-background p-3`. A checked option keeps this neutral box: most options are checked, so blue boxes would cover the page, and the checkbox already shows the state. Only the selected folder icon color gets `border-primary bg-tint`. This removes the bars that curve at the ends. The variant name stays. Section headers `text-sm font-semibold`, `bg-card`. Rows `text-sm`, descriptions `text-sm text-muted-foreground`. Help buttons are the new `SettingsHelpToggle` (`smallGhostIconButtonClass`, `aria-expanded`).
  - `RC/DesktopSettingsSection.tsx`: `PageHeader`, delete the 23 `border-l-*` classes, `text-base` → `text-sm`, the amber block → `Notice tone="attention"`, delete the `[accent-color:…]` classes, checkboxes 16px. The text of `folderIconWhenPhotoPendingDescription` ends with "…choose the color of that folder's icon in the folder list." instead of "so the sidebar does not show every folder as urgent red", which is no longer true.
  - `RC/settings/*`, `RC/PipelineConcurrencySettings.tsx`: tokens, `buttonClass`.
- Tests: unit tests with replaced classes. E2E `settings.spec.ts` finds texts and stays unchanged.
- Docs: none. `02-catalog-and-metadata/01-folder-scan-and-catalog/configuration.md` line 17 ("highlighted in amber" for an outdated scan) is still true.
- Preview: `31-settings`, `32-settings-open`, `46-settings-1024`, and `82` to `85` from `capture-dialogs.spec.ts`. **Parts**: (1) page and sections, (2) single options.
- Acceptance: check passes. By hand: Tab through one open section. The section header, every field and every help button show the focus mark.
- Parallel: no

### [x] PD.5b Dialogs, help and first start

- Files:
  - `R/hooks/use-dialog-focus.ts` (new, Design 5).
  - `RC/ConfirmActionDialog.tsx`: `role="dialog"`, `aria-modal="true"`, `aria-labelledby` from `useId`, `useDialogFocus`. Cancel keeps the first focus. Buttons: Cancel `secondary`, confirm `danger` or `primary`. `emphasizeCancel` with a destructive tone needs no extra border any more, but the prop stays. This fixes the delete dialog of People and all others built on it.
  - The other dialogs of PD.5b: `bg-overlay`, `bg-card`, title `text-base font-semibold`, close button `ghost`, `icon`, `useDialogFocus`, and the three attributes where they are missing (`PipelineBlockedDialog`, `PipelineOnboardingModal`, `SpeechModelDownloadDialog`, `TvBroadcastDialogs`). Escape works as today in each dialog.
  - `guided-content/*`, `onboarding/*`: slide title 20px (`text-xl font-semibold`), block headings `text-lg`, text `text-base leading-7`. This is reading material, so it is the one place with larger text. Main button `primary`, back `secondary`. The large icons keep their size and get no tinted background. `GuidedSlidePanel` is always a `role="dialog"`, at most 680px high and 896px wide, without gradients. `PipelineOnboardingModal` uses the same panel. The models sheet lies above the slides that open it.
  - `RC/RunPipelinesSheet.tsx`: M9, M11. Only E2E builds show it.
  - `R/startup/DatabaseStartupOverlay.tsx`: tokens, 16px title.
- Tests: `use-dialog-focus.test.tsx` (Tab at the end goes to the start, Shift+Tab the other way, disabled buttons are skipped, focus returns, an element with `autoFocus` keeps it, nothing happens while closed). `ConfirmActionDialog.test.tsx`: role, name, Cancel focused. `SidebarTree` treats a click in `[role='dialog']` as inside its menu: run its tests, add one that a click in a `ConfirmActionDialog` does not start a tree action. Capture suite: the delete dialog by `getByRole("dialog")`.
- Docs: none.
- Preview: `01-welcome`, `21-people-delete-dialog`, `56-pipeline-help`, `57-people-help`, `58-models-sheet`, and from `capture-dialogs.spec.ts` (new) `78` to `81` and `88` to `93`. **Parts**: (1) questions like "Delete person?", (2) help and first start.
- Acceptance: check passes, `video-speech-to-text`, `external-links`, `pipeline-orchestration`, `tv` specs pass. By hand: open the delete dialog, press Tab ten times, focus stays inside. Close it, focus is back on the delete button.
- Parallel: no

### [x] PD.5c Progress dock

- Files: all of PD.5c in the inventory.
  - The dock is `bg-sidebar` with `border-t border-border`. The header row is 28px with ghost buttons `h-5`, title `text-xs`.
  - `cards/ProgressCardBody.tsx`: `ProgressBar`, title `text-sm font-semibold`, error `Notice tone="failed"`. The bar is blue while running, green when done, red when failed, and amber when the job was cancelled or stopped early, because work is left (`lib/dock-card-status.ts`, with unit tests). New prop `status?: WorkStatus` (default `inProgress`). Delete `secondaryBarClassName`, nothing passes it.
  - `PipelineBundleCard.tsx`: state words through `workStatusTextClass`.
- Tests: `progress-dock` unit tests with replaced classes. `video-speech-to-text.spec.ts:424` finds a card by the class `justify-between`: keep it on the title row.
- Docs: `docs/PRODUCT-FEATURES/09-background-processing/03-cancellation-and-eta.md` gets the bar colors.
- Preview: `33-progress-dock`, `51-dock-states`, `03-folders-grid` (idle dock), `86-dock-ended`, `87-dock-collapsed`. One part.
- Acceptance: check passes. By hand: a real scan, watch it run and finish, collapse and expand.
- Parallel: no

### [x] PD.6 Photo viewer and info panel

- Files: all of PD.6 in the inventory.
  - `MV/viewer-styles.ts`, `MV/swiper-viewer.tsx`: photo background `hsl(var(--sidebar-background, <old>))`, thumbnail rail the same with a `--border` line, buttons over the photo per M14 with 0.72 (the TV value; one opacity cannot differ between app and TV) and with their size and 8px corners as before, active thumbnail 2px `--highlight` with a 2px dark gap. Every variable has today's value as fallback.
  - `MV/swiper-viewer.css`: `background: hsl(var(--sidebar-background, 222 47% 11%) / 1)`. The file also has `background: #020617` before it, but the later line wins, so `222 47% 11%` is what the TV page shows. No Tailwind in this file.
  - `MV/photo-with-info-panel.tsx`: tabs with the look of `TabList` as inline styles: no box, 2px underline, `role="tab"`. The panel is `--card`, the close button 32px.
  - `MV/face-bounding-box-overlay.tsx`: unchanged. Blue marks a face, yellow the selected one.
  - Info panel files: section titles `text-sm font-semibold`, labels muted, `text-amber-500` → `text-warning`. The classes `desktop-info-section-title` and `desktop-info-field` stay.
  - `RC/DesktopSpeechInfoSection.tsx`, `RC/FaceTagSelect.tsx`: surface, and a width that fits the panel at 1024.
  - `MV/grid/media-item-grid-card.tsx`: on a card narrower than 212px the dots button lies below the stars instead of on them.
- Tests: `photo-with-info-panel.test.tsx` and `swiper-viewer-thumb-active.test.tsx` where they check a color. `viewer-info-panel.spec.ts` lines 65 and 66 and `capture-screens.spec.ts` line 141 click the tabs by role `button`: change it to `tab`. Search `tests/` for others. A new unit test reads `swiper-viewer.css` and expects no `@apply`, `@import` or `@theme`, and a fallback for every variable of the viewer files. It is `R/lib/viewer-tv-colors.test.ts`, because `MV` has no node types.
- Captures: `capture-viewer.spec.ts` (new), screens `94` to `103`.
- Docs: `01-library-browsing-and-media-viewer/04-photo-info-panel.md`, if it names a changed color.
- Preview: `10-viewer`, `11-viewer-info`, `12-viewer-face-tags`, `59-viewer-face-selected`. **Parts**: (1) viewer, (2) info panel.
- Acceptance: check passes, `viewer*` specs pass. `dist-renderer/tv.html` still links one stylesheet without Tailwind output, and the TV page looks as before. By hand: video, slideshow, zoom, a white and a black photo.
- Parallel: no

### [x] PD.7 Remove leftovers and guard the design

No visual change, no preview.

- Files: `R/styles.css`: delete the six `--ai-search-*` variables and their `@theme` lines. Fix what the guard finds.
- Tests: `R/lib/design-tokens-guard.test.ts` (new). It reads all `.ts`, `.tsx` and `.css` files of `R/` and `MV/` without tests and fails with file and line on: hex colors and `rgb(`/`hsl(` with fixed numbers, Tailwind palette classes (`bg-slate-700` and the like, also `white` and `black`), `ai-search-(panel|control|border|text|muted|accent)`, `outline-hidden`, `text-[…px]`, and `bg-primary` outside `ui/button-class.ts`. The allowed exceptions of Design 7 are a list in the test, each with its reason. The folder `RC/folder-ai-summary-classic/` is exempt as a whole: it keeps the old look on purpose.
- Docs: the rule and the exceptions in `apps/desktop-media/AGENTS.md`, `packages/media-viewer/AGENTS.md`, `CLAUDE.md` (Styling) and `.cursor/rules/`. The master plan's progress log is written by the lead.
- Acceptance: check passes, the **full** `pnpm test:e2e` has no failure that is not in the list from before PD.1a, the captures equal those of PD.6, and the bundle has no `ai-search-panel`.
- Parallel: no

### [x] PD.fix Findings of the review

- Dock: `dockCardStatus` and `bundleWorkStatus` get the counts of failed files. Some failed files keep a card green with a red `data-failed-count`, all failed files make it red, also when the scheduler reports "succeeded". Path analysis stores its failed files, image analysis reports them.
- Strip: image analysis that was not started always shows the empty circle, whatever the folder icon setting says.
- Keyboard: the "..." button of a photo appears on focus, tabs have arrow keys, only the top dialog gets Escape and the arrows, and the focus stays in a dialog when its slide changes.
- Tooltips and names for icon buttons and fields, `aria-pressed` on toggles, tooltips of the dashboard tables use the visible word.
- Guard: also finds `outline-none` and `ring-0` on focus, `text-[...rem]`, `oklch()` and color names in styles.
- `extract-frames.ts` removes its temp folder also when ffmpeg is cancelled or cannot start.
- Left for a later phase: folder tree marks that differ only by color.

## Risks and edge cases

- **Body text of 14px** moves the layout of every page. PD.1a looks at all captures, not only the six shown.
- **The global button rule** still styles many plain buttons. A button with `buttonClass` sets all properties of that rule. When a plain button looks wrong, give it `buttonClass`. Do not change the rule.
- **`text-primary` and `bg-primary` are different blues.** The guard forbids `bg-primary` outside `ui/button-class.ts`.
- **P4 imports the shared theme.** Every variable the app does not define falls back to the shared value. PD.1a defines all of them except the charts, which nothing uses.
- **Unlayered CSS** (Swiper, `swiper-viewer.css`) beats every utility and the focus rule. Check the focus mark in the viewer by hand.
- **No `@container` on the scrolling pane of the dashboard.** It can become the frame for its `position: fixed` dialogs. That is why the pane width is measured.
- **Status words are wider** than the old marks. Check `37-subfolders-states` and `43-subfolders-1024`.
- **Mocked states** can hide a real problem. Each preview also includes the running app with real data.
- **Copied test photos** in the visual library are the same few pictures. That is fine for the look.

## Deviations from the master plan

1. **PD.0a and PD.0b added**: captures with real progress states, subfolders and 1024x720. Without them the status colors cannot be judged.
2. **PD.7 added**: a test that keeps fixed colors out, and removal of the old search colors.
3. **Steps split**, because one preview would be too much at once: PD.1 into theme and controls, PD.2 into cards and tables, PD.3 into view and menus, PD.4 into people, albums and the rest, PD.5 into settings, dialogs and dock. 16 commits instead of 6, 13 with a preview.
4. **Behaviour changes that are not only look**, all needed for keyboard and screen reader use: Tab stays inside dialogs and focus returns, People tabs and viewer tabs have the role `tab`, "More" in the tree appears on focus, jobs have a visible word. No function is added or removed.
5. **Status meaning changes**: work that was not started is no longer red, and a finished run with some failed files stays green with a red count (user, 2026-12-25). Red alone means that every file failed. The product docs change with it.
6. **Two colors that the mockup does not have**: `#70747d` for the edge of text fields and `#c93a34` for red fills. The approved line color and light red miss the contrast the master plan asks for.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->
