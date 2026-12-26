# Shared app navigation in the desktop client: master plan

Plan folder: `docs/IMPLEMENTATION-LOG/refactoring/2026-12_shared-app-nav/` (this file is `master-plan.md`)
Status: in progress
Auto-merge: all automatically, when the merge check passes (user, 2026-12-25). The `app-nav-v0.1.1` tag still waits for the user

## Context and goal

The desktop client has its own left sidebar (`MainAppSidebar` in `packages/media-viewer`) and its own toolbar. The `shared-packages` repo released `@emk/app-nav` 0.1.0 (left panel, page frame, 48px top bar) and `@emk/ui-kit` 0.1.1 on 2026-12-24. The goal is one navigation frame for all apps, without losing what the desktop sidebar does today.

## Findings

| Question | Answer |
|---|---|
| Left panel usable? | **Yes, after a small `app-nav` 0.1.1.** 0.1.0 cannot be adopted as it is |
| Top bar usable? | **Partly.** Page title and icon actions fit. The two-row folder status strip does not, and stays in the page |
| One without the other? | Panel first, top bar second. Both come from `AppShell`, so the bar appears with the panel and is filled in a second step |
| Tailwind v4 first? | **Yes, required.** The desktop is on v3.4 |

**Tailwind (tested by compiling both ways).** Under the desktop's v3 setup, 55 of the panel's 356 classes produce no CSS, including its width, its background and its icons-only layout. The desktop's own code compiles under v4, apart from the `ai-search`, `success` and `warning` colors and the animation classes, which live in the v3 config and need moving. Electron 38 is Chrome 140, new enough for v4. The TV page (`tv.html`) uses no Tailwind, so old TV browsers are not affected. `tailwind-merge` 3 in the app already targets v4.

**What blocks `app-nav` 0.1.0 in this app:**

| Gap | Why it matters here |
|---|---|
| Layout is stored only in cookies | The packaged app loads from `file://`. Tested in the project's Electron: the cookie is silently dropped, so the layout would reset on every start |
| Destinations are links with flat child lists | No place for the folder tree (lazy loading, status icons, right-click menu) or the albums section |
| Panel is fixed at 256px | It is 320px today, and folder names need the room |
| Page is capped at 1920px (`max-w-[120rem]`) | The photo grid would stop growing on wide monitors |
| Brand is always a plain link | On `file://` a click leaves the app |

**What the desktop must handle itself:**
- No router: the current view is several `useState` values in `App.tsx` (1003 lines).
- `electron/window.ts` has no guard for links that open a new window or navigate away.
- The global `button` rule in `styles.css` would draw borders and fills on the shared panel's buttons.
- `--radius` is never defined, so by the CSS all 261 `rounded-sm/md/lg` corners are square today. The shared theme sets 8px, which would round the whole app.
- `AppShell` renders `<main>` and `<h1>`. The desktop has its own `<main>`, and many pages have their own `<h1>`.
- E2E tests find the sidebar by its `<aside>` role and an `84px` class.

## Scope

- In scope: Tailwind v4 in the desktop, `app-nav` 0.1.1, the left panel, the top bar, tests and docs.
- Out of scope: light theme, a router library, `@emk/auth`, `accounts` and `billing`, a custom window title bar, replacing desktop dialogs with `ui-kit` controls.

## Execution

- Base: `dev` (`main` is the release branch)
- Branch: `feat/shared-app-nav`, then `feat/shared-app-nav-p<n>`
- Worktree: yes, `C:/EMK-Dev/worktrees/ai-media-library-shared-app-nav`. Run `pnpm install` and `rebuild:native` there
- Check: `pnpm typecheck && pnpm test`, then in `apps/desktop-media` `pnpm build` and `pnpm test:e2e:ci-smoke`. The repo has no `lint` script, although `CLAUDE.md` lists one
- Commits: `<step id>: <what changed>`, body says why
- Pull requests: sentence title. Body: functional summary, technical summary, test plan, as in the latest merged ones
- Merge: green CI, then squash
- Checkpoints: blocking findings, and **every main part of a UI change** (user, 2026-12-25). For each part: build it, show the user the real app before and after, and commit only after the user confirms that part. Auto-merge applies to a pull request only when all its parts are confirmed
- Release: `dev` to `main` is a separate request
- **P2 is in the `shared-packages` repo** and follows its `AGENTS.md`: base `main` by pull request, check `pnpm check && pnpm test:packages`. That repo is public, so nothing there names this app. The release tag is pushed only after the user confirms it

## Phases

P1 and P2 are independent and can run in parallel. P3 follows P1. PD follows P3. PF follows PD. P4 needs P2 and PD, and follows PF. P5 follows P4.

### P1: Tailwind CSS 4 in the desktop client

- Status: done
- Phase file: `P1-tailwind-4.md`
- Delivery: branch `feat/shared-app-nav`, plan worktree, PR "Move the desktop client to Tailwind CSS 4" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none. Answered by the user on 2026-12-25: the look does not have to stay as it is. Structure and functional logic stay; look and feel, including the color theme, should improve

Steps:
- P1.1 Add this plan, and capture before-screenshots of the main screens (folders, albums, people, settings, AI summary, viewer).
- P1.2 Switch the build: `tailwindcss` 4 with `@tailwindcss/vite` in `vite.renderer.config.ts`. Remove `postcss.config.mjs`, `autoprefixer` and `tailwindcss-animate`, and add `tw-animate-css`.
- P1.3 Move `tailwind.config.ts` into `styles.css`: `@theme inline` tokens including `ai-search`, `success` and `warning`, the class-based `dark` variant, and `@source` for `packages/media-viewer/src`. Use the Tailwind 4 defaults, the shared 8px radius, and the `border` token as the default border color. No compatibility stylesheet for the old look.
- P1.4 Rename changed utilities: `shadow-sm` to `shadow-xs` (15), `outline-none` to `outline-hidden` (24). Do **not** let the upgrade tool rename `rounded` to `rounded-sm`: this app overrides `rounded-sm`. Check the 79 `space-x/y` uses, because the v4 selector differs.
- P1.5 Compare after-screenshots and fix what is broken: lost spacing, unreadable text, overlaps. Intended changes are fine. Update the Tailwind notes in `apps/desktop-media/AGENTS.md`, `CLAUDE.md` and `.cursor/rules/desktop-media.mdc`.

### P2: `@emk/app-nav` 0.1.1 (in `shared-packages`)

- Status: done
- Phase file: `P2-app-nav-0-1-1.md` (kept in this plan folder, not in the public repo)
- Delivery: branch `feat/app-nav-host-options`, worktree `C:/EMK-Dev/worktrees/shared-packages-app-nav`, PR into `main`, then tag `app-nav-v0.1.1`
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. All additions are optional, so existing apps keep working

Steps:
- P2.1 Storage with or without cookies: an optional writer on `AppShell` that receives the full `SidebarPreferences`. Without it, the panel writes cookies as in 0.1.0. With it, the panel writes no cookies and the app stores the layout itself (`sidebar-cookies.ts`, `use-sidebar-style.tsx`). Tests cover both.
- P2.2 (two commits, P2.2a and P2.2b) Destination content: an optional `content` node below a destination with its own expand toggle, hidden in icons-only. Selecting that destination in icons-only expands the panel (`app-panel-types.ts`, `nav-section.tsx`, `nav-item.tsx`).
- P2.3 Frame options: panel width, full-width page, and a title override for the top bar (`app-shell.tsx`, `workspace-header.tsx`).
- P2.4 `brand.inApp`: an app can opt in to its own `Link` for the brand. Without it the brand stays a plain link (`app-sidebar.tsx`).
- P2.5 Tests, README, changelog and version. Release after the user's confirmation.

### P3: Navigation state and actions in the desktop

- Status: done
- Phase file: `P3-navigation-actions.md`
- Delivery: branch `feat/shared-app-nav-p3`, plan worktree, PR "Move desktop navigation into named actions" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. No visible change

Steps:
- P3.0 E2E spec `navigation-rules.spec.ts` for today's sidebar and view rules. It passes before any code moves, and unchanged after P3.3.
- P3.1 `src/renderer/lib/navigation-path.ts`: pure functions between app state and paths such as `/folders`, `/albums/smart/<kind>`, `/insights/duplicate-files`, with tests.
- P3.2 (two commits: P3.2a pure state transitions, P3.2b actions) `src/renderer/actions/navigation-actions.ts`: one named action per destination, built from the open and toggle handlers in `App.tsx`, with tests.
- P3.3 `src/renderer/hooks/use-desktop-navigation.ts`: owns the section state. `App.tsx` uses it and shrinks.
- P3.4 `electron/window.ts`: deny new windows and navigation away from the app page. External links open in the system browser, as the product docs say. Today they open a second app window (user, 2026-12-25).

### PD: Visual design of the whole app

- Status: done
- Phase file: `PD-visual-design.md`
- Delivery: branch `feat/shared-app-nav-design`, plan worktree, PR "Refresh the look of the desktop client" into `dev`, one commit per confirmed part
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. Answered by the user on 2026-12-25: theme "Graphite + blue" of `design-mockup.html`, scope the whole app. Structure and functional logic stay. Texts and actions in the mockup are examples: no function is added or removed

Steps, each with a preview that the user confirms before the commit. The phase file splits them into smaller ones:
- PD.0 Capture suite with real progress states, subfolders and 1024x720, and a new baseline. No preview.
- The old sidebar gets only the new theme colors, because P4 replaces it.
- PD.1 Theme: the graphite tokens in `styles.css`, status colors (not started neutral, in progress accent, attention amber, done green with a red count when some files failed, red only when all failed), text sizes, and the base button and input styles.
- PD.2 Folder dashboard: cards, progress, status colors, actions, tabs.
- PD.3 Folder view: status strip, thumbnail grid and list, AI search, quick filters, menus.
- PD.4 People, albums and documents: tables, tabs, forms, empty states.
- PD.5 Settings, dialogs, onboarding and the progress dock.
- PD.6 Photo viewer and its info panel (`packages/media-viewer`).
- PD.7 Remove the old search colors and add a test that forbids fixed colors. No preview.

Each step moves the hard-coded colors of its area (about 96 hex values and 118 palette classes in total) into theme tokens.

### PF: Folder status checklist

- Status: done
- Phase file: `PF-folder-status.md`
- Delivery: branch `feat/shared-app-nav-folder-status`, plan worktree, PR "Choose which AI jobs count for the folder status" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. Approved by the user on 2026-12-25

Scope:
- PF.1 Setting "Counts toward folder status" with one entry per AI job: face detection, AI search index, image analysis, rotation, speech to text, geo-location. It replaces "Image analysis pending — folder icon". Default: face detection, AI search index and image analysis on. Stored settings with `green` start with image analysis off, `red` and `amber` with it on.
- PF.2 The folder status comes from the selected jobs only. A job that does not apply to a folder (for example speech without videos) is skipped. Fixed colors: gray not started, blue in progress, green all selected jobs done, red all failed. Settle what the status strip shows for jobs that are off.
- PF.3 The tooltip in the tree lists what is open, for example "Image analysis: 40 of 148".
- PF.4 **Preview for the user before the commit**: the setting, the tree and the tooltip. Then docs and E2E.

Watch the cost: the tree reads the status of many folders in one query, and speech, rotation and geo-location add columns to it.

### P4: Left panel

- Status: in progress
- Phase file: `P4-left-panel.md`
- Delivery: branch `feat/shared-app-nav-p4`, plan worktree, PR "Use the shared navigation panel" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. Answered by the user on 2026-12-25:
  1. Corners: adopt the shared 8px radius in the whole app.
  2. Panel structure: groups. Library (Folders, Albums, People), Documents, Insights, Settings.

Steps:
- P4.1 Raise pnpm to 10.29.3 or later in `package.json` and all four CI jobs, so checksums of packages installed by address are stored. Add `ui-kit` 0.1.1 and `app-nav` 0.1.1.
- P4.2 Import the shared styles, keep the desktop colors, set the sidebar tokens, and stop the global `button` rule from reaching the shared frame.
- P4.3 Save the panel layout in app settings (`src/shared/ipc.ts`, `electron/storage.ts`, `apply-persisted-app-settings.ts`), starting from the stored `sidebarCollapsed`. Add tests.
- P4.4 Build the panel profile and a `Link` that runs the P3 actions. "Add library folder" and "Create album" become the `trailingAction` of Folders and Albums. Settings stays at the bottom. The brand uses `inApp`. `Link` always prevents the default click. The folder tree is now visible beside every page, so opening a folder dashboard or a duplicate search from it closes the page in front and makes Folders active. Reuse `DesktopFoldersSidebarPanel` and `DesktopSidebarAlbumsSection` as content, at 320px.
  Also from the PD analysis: the active entry needs a blue tint while hover is gray, but the shared panel uses `sidebar-accent` for both. The library root shows its full path today, the mockup shows the folder name with the path as tooltip. The `button:disabled` and focus rules must not reach the shared frame either.
- P4.5 **Two previews for the user before the commit**, first the panel and its content (groups, folder tree, albums section, icons only), then the whole frame: `AppShell` replaces the grid and `<aside>` in `App.tsx`, and `<main>` in `DesktopAppMain` becomes a `<div>`. Check the viewer, dialogs, floating mode and `Ctrl+B`.
- P4.6 Update `tests/e2e/fixtures/desktop-sidebar.ts`, `sidebar-navigation.spec.ts` `navigation-rules.spec.ts`, and the 13 spec files, the fixture and the capture suite that use `main-panel`. Run the full E2E suite. It has 9 failures from before this plan, listed in the log; repair the ones with outdated selectors.
- P4.7 Remove what has no use any more: `DesktopAppSidebar.tsx`, the Insights and Documents sidebar sections, `expandedSidebarSection` with its functions, and the effect that unfolds a section.

### P5: Top bar and cleanup

- Status: todo
- Phase file: `P5-top-bar.md`
- Delivery: branch `feat/shared-app-nav-p5`, plan worktree, PR "Use the shared top bar" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none. Answered by the user on 2026-12-25: the bar shows the folder name, with the full path in its tooltip, and the status strip stays below it. PD.3 designs the folder view for that

Steps:
- P5.1 **Preview for the user before the commit**: move search, filters, grid/list, TV and more actions from `DesktopMainToolbar` into `PageHeaderActions`. The AI status strip and filter counts stay in the page.
- P5.2 Remove the duplicate `<h1>` from People, Settings, Albums, Documents, Insights and Duplicate files. Move their header actions into the bar where they fit.
  The folder dashboard also has its own title, refresh and close buttons: decide with the user what moves.
- P5.3 Remove `MainAppSidebar` and its tests from `packages/media-viewer`, and `main-app-sidebar-active-section-id.ts`.
- P5.4 Update the affected pages in `docs/PRODUCT-FEATURES/`, `AGENTS.md`, `CLAUDE.md` and the Cursor rules. Run the full E2E suite.

## Verification

- Each phase: the check command, plus the review named in the phase.
- P1: no screen is broken compared with the before-screenshots.
- P2: `pnpm test:packages` builds the packed files in empty apps.
- P4 and P5: run the **built** app, not only `pnpm dev`, because dev uses `http://localhost`, where cookies work. Change the layout, restart, and confirm it is kept. Check a deep folder tree, the right-click menu, a window wider than 1920px, and the 1024px minimum width.

## Open questions

None.

## Progress log

<!-- one line per phase event: date, phase, status, commits, PR, review result -->
- 2026-12-25: plan approved, worktrees created
- 2026-12-25: P2 in progress. User decided: version 0.1.1 (all additions are optional) instead of 0.2.0, and the brand link is opt-in. P2.1 done (7652571)
- 2026-12-25: P2.2a done (0dfc495). P1 in progress, without the goal of keeping the old look (user)
- 2026-12-25: P2 steps done (7652571..9bc5df8), check and packed-package test pass, in review
- 2026-12-25: P2 reviewed (no blocking findings, nits fixed in 648ea94), https://github.com/EMK-solutions/shared-packages/pull/7 merged (dc54bd7). The user must confirm the tag app-nav-v0.1.1
- 2026-12-25: design mockup shown to the user. Scope decided: the whole app. Color theme still open
- 2026-12-25: user chose Graphite + blue and wants to confirm every main part of a UI change. Phase PD added
- 2026-12-25: P3 planned. User decided: links in the system browser, folder name in the top bar, and no release tag yet: ask again before P4
- 2026-12-25: P1.1 done (19d77b6). Two unit tests of native-face-real-image fail here without this work: they download a face image from a website that no longer returns one
- 2026-12-25: `dist-renderer/tv.html` links one stylesheet, the shared `swiper-viewer` chunk. It must stay free of Tailwind
- 2026-12-25: P1.2 to P1.5 done (4a7c409, 9b83a21, 938200e, 0f95734), in review. Before and after pictures shown to the user, who confirms them before the merge
- 2026-12-25: for PD: left accent bars in Settings curve at the ends, People tabs are separate rounded shapes, the sidebar Collapse button shows no focus mark, the delete dialog does not trap Tab
- 2026-12-25: user confirmed the before and after pictures of P1 for the merge into dev
- 2026-12-25: P1 done, reviewed in two rounds, https://github.com/EMK-solutions/ai-media-library/pull/82 merged (dbe8e2e). P3 in progress
- PD must check the dashboard tables at 1024x720 with a long subfolder name
- 2026-12-25: P3 steps done (f246a70..87def5c), review without blocking findings. Failing in the full E2E suite before and after P3: folder-ai-summary (2), photo-analysis-warmup-cancel, quick-filters, search-timing-diag, semantic-search (3), video-face-detection. Some look for "Open AI image search", now "Open AI search"
- 2026-12-25: found in P3, older than this plan: React error 185 when folders of 540 to 900 photos open quickly one after another. Proposed to the user as a separate task
- 2026-12-25: P3 done, https://github.com/EMK-solutions/ai-media-library/pull/83 merged. PD in planning
- 2026-12-25: PD planned
- 2026-12-25: PD.0a done (50dd66e). User decided: a finished job with some failed files stays green with a red count, the pending color setting keeps its three options, six previews
- 2026-12-25: PD.0b done (5d32ae6). Design part 1 (PD.1a, PD.1b) confirmed by the user from the before and after pictures
- Leave `face-detection-perf-diagnostic.spec.ts` out of full E2E runs: it reads private photos at fixed paths
- 2026-12-25: crash fix merged, https://github.com/EMK-solutions/ai-media-library/pull/84 (bafb445). Bring `dev` into the design branch before PD.3
- 2026-12-25: the user confirmed that the folder color shows AI analysis (face detection, AI search index, and image analysis by the "pending" setting), not the folder scan. It stays that way in PD
- Found: `getFolderAiRollupsForPaths` passes 0 failed files, while the dashboard counts them. A folder with one failed file never turns green in the tree, but the dashboard calls it done. The user wants them aligned in PD.3 with the dashboard rule
- 2026-12-25: the user approved phase PF, a checklist of the AI jobs that count for the folder status
- 2026-12-25: PD.2 built. The user wants both dashboards: setting "Dashboard layout" with "Compact cards" (default) and "Classic". The old cards and tables must not be deleted, and later steps keep Classic working. The user compares both and may change the default
- 2026-12-25: a change of "Dashboard summary data refresh" alone was not saved. Fixed in its own commit on the design branch
- 2026-12-25: PD.3 confirmed by the user with changes to the status row: larger icons, no "photos" and "videos", larger dots, and only the empty circle for "not started". Rule for all later parts: a clean UI with few labels
- To do before the PD pull request: repair E2E tests with outdated texts (quick-filters :163, semantic-search :244/:292/:346, photo-analysis-warmup-cancel :18, folder-ai-summary "wrongly rotated")
- Known, not part of this plan: the OR / AND choice in the quick filters has no effect
- 2026-12-25: PD.4 confirmed by the user, with the large icons kept on the number cards of Duplicates
- 2026-12-25: PD.5 confirmed by the user, with a TV icon in the TV questions. The user asked to continue in auto-approved mode: later parts are committed without waiting for a confirmation, the pictures are still sent. A release tag still needs an explicit yes
- 2026-12-25: PD.6 done in auto-approved mode, pictures sent to the user
- 2026-12-26: PD.7 (3250ec7, 099fd2d) and two reviews. Three blocking findings (dock colors with failed files, image analysis not started in the status strip, hidden menu button with keyboard focus) and the nits fixed in 1b61e32
- 2026-12-26: PR 86 opened. Second review found one regression (arrow keys switched tabs instead of photos after a click on an info panel tab), fixed with a test, and five nits fixed
- 2026-12-26: PD done, PR 86 merged into `dev`. PF started
- 2026-12-26: PF planned in `PF-folder-status.md`: five steps, tree marks with different shapes, amber only in the dashboard. In auto-approved mode the steps are committed first; the lead checks and sends the pictures before the pull request
- 2026-12-26: PF done, PR 88 merged into `dev` (d5c4355). Two reviews: one blocking finding each, both fixed. P4 waits for the user to confirm the release tag `app-nav-v0.1.1`
- 2026-12-26: The user confirmed the release. `app-nav-v0.1.1` published from `shared-packages` commit dc54bd7, release workflow green, asset `emk-app-nav-0.1.1.tgz`. P4 started
