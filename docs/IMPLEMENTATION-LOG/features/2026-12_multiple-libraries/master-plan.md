# Multiple libraries, one open at a time: master plan

Plan folder: `docs/IMPLEMENTATION-LOG/features/2026-12_multiple-libraries/` (this file is `master-plan.md`)
Status: done
Auto-merge: all automatically, when the merge check passes (user, 2026-12-25). Auto-approved mode (user, 2026-12-25): no stops for routine approvals

## Context and goal

The desktop app keeps everything in one database. The user wants up to 5-10 separate ones, each for its own folders, for example "Family" and "Documents". Each library gets its own database, folders, people, albums and face crops. One library is open at a time, and switching restarts the app.

A restart is the safe choice: about 200 calls in 60 files read one shared connection (`electron/db/client.ts`), and running jobs fetch it again after each wait. Swapping it mid-job could write into the wrong library.

## Scope

- In scope: create, rename, switch, remove and restore libraries; per-library folders; recovery when a library cannot be opened; docs and tests.
- Out of scope:
  - searching or running AI jobs across libraries
  - sharing people between libraries
  - switching without a restart
  - splitting the existing database while keeping its AI results
  - using the `library_id` column: it stays `local-default` in every database
  - the `"default"` library ID in `electron/face-rotation-check.ts`, probably a bug, which is a separate fix

## Design decisions

| Topic | Decision |
|---|---|
| Library list | `<userData>/libraries.json`: version, active ID, and per library `id`, `name`, `dataDir`, `createdAt`, `initializedAt`, `removedAt`. Written to a temp file and renamed, with the previous version kept as `.bak` |
| Existing install | Without a list file there is one default library whose data folder is `userData`. No file moves. The list file is first written when a library is created or renamed |
| New library | `<userData>/libraries/<id>/` with `desktop-media.db`, `library-settings.json` and `face-crops/`. At most 10 libraries |
| Active library | Resolved once at startup, before the window and IPC, and fixed until the app exits. Late writes from the old window therefore still go to the old library |
| Settings | Only `libraryRoots` is per library. The default library keeps its roots in `media-settings.json`, so an older app version still works. Other settings, AI models, GeoNames and caches stay shared |
| Missing database | A library that was opened before and has lost its database file is an error. It is never silently recreated empty |
| Code names | `LibraryProfile` in code, because `handleAddLibrary` and `libraryRoots` already mean folders |

## Execution

- Base: `dev` (`main` is the release branch)
- Branch: `feat/multiple-libraries`, then `feat/multiple-libraries-p<n>`
- Worktree: yes, `C:/EMK-Dev/worktrees/ai-media-library-multiple-libraries`, next to the existing one. Run `pnpm install` and `rebuild:native` there
- Check: `pnpm typecheck && pnpm test`, then in `apps/desktop-media` `pnpm build` and `pnpm test:e2e:ci-smoke`. There is no `lint` script. The navigation plan reports two `native-face-real-image` tests that already fail locally; compare with `dev` first
- Database tests: a local `pnpm test` **skips** 74 tests, including the SQLite ones, because `better-sqlite3` is built for Electron. Also run them through Electron, in `apps/desktop-media` with Git Bash: `ELECTRON_RUN_AS_NODE=1 "$(node -p "require('electron')")" node_modules/vitest/vitest.mjs run <files> --pool=forks`
- Speed: still run every check, but run independent parts at the same time: typecheck, the plain-Node suite and the Electron-as-Node suite together, then the smoke E2E as two shards (`--shard=1/2` and `--shard=2/2`, each with its own `--output` folder). No more than two shards, because another session tests on this machine. Ad hoc check scripts should finish in about a minute
- E2E setup in a new worktree: run `pnpm run ensure:electron` from PowerShell. From Git Bash it picks up a `tar` that cannot read `C:` paths
- Commits: `<step id>: <what changed>`, body says why
- Pull requests: sentence title. Body: functional summary, technical summary, test plan, as in the latest merged ones
- Merge: green CI, then squash
- Checkpoints: blocking findings only. UI steps are checked in the real app with screenshots before the commit, and the screenshots go to the user without waiting for an answer
- Rules: [CLAUDE.md](/CLAUDE.md), [desktop AGENTS.md](/apps/desktop-media/AGENTS.md), [product docs conventions](/docs/PRODUCT-FEATURES/CONVENTIONS.md)
- Parallel work (user, 2026-12-25): another session is changing `dev`. Fetch and merge `origin/dev` into the plan branch before each phase, and again right before each pull request merges. Resolve overlaps on the plan branch, keep the other session's behaviour, and run the check again. Never touch the main checkout or another session's worktree, and never force-push `dev`
- Running the app: never use the root `pnpm dev` or `pnpm dev:desktop` here. They stop every process on ports 5173-5196, including the other session's dev server. Use `pnpm dev` inside `apps/desktop-media` with `EMK_DESKTOP_RENDERER_PORT=5300`. Always set `EMK_DESKTOP_USER_DATA_PATH` to a test copy, because the default is the user's real data
- Release: `dev` to `main` is a separate request

**Overlap with the active `feat/shared-app-nav` plan.** It replaces the sidebar and moves code out of `App.tsx`. The switcher is in the top row of `DesktopAppSidebar` (deviation 1 in P3), so that plan must keep `LibrarySwitcher` when it replaces the sidebar. Before P2 and P3, update from `dev`. Expect small conflicts in `App.tsx`, `src/shared/ipc.ts` and `electron/storage.ts`.

## Phases

P1, P2 and P3 run in order. P4 runs last.

### P1: Per-library storage

- Status: done
- Phase file: `P1-library-storage.md`
- Delivery: branch `feat/multiple-libraries`, plan worktree, PR "Prepare the desktop app for more than one library" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. Answered by the user on 2026-12-25: new libraries live inside the current app data folder. The list still stores a path, so a custom location can be added later

No visible change. Steps:
- P1.1 Add this plan. Add `src/shared/library-profiles.ts` (types, limit, name validation) and `electron/library-profiles/registry.ts` (read, write, backup). Tests: no file, damaged file with a good backup, both damaged (error, nothing overwritten), limit, duplicate names, Windows and POSIX paths.
- P1.2 `electron/library-profiles/active-library.ts`: `resolveActiveLibrary(userDataPath)` and `getActiveLibrary()`. Call it in `electron/main.ts` after `setPath("userData")`. A failed result is kept and reported, not thrown.
- P1.3 `electron/db/client.ts` and `electron/startup/initialize-database.ts`: open the active library's folder. Refuse to create a file when `initializedAt` is set. Set `initializedAt` after the first successful open. Tests in `initialize-database.test.ts`: first open, reopen, missing file, and `EMK_DESKTOP_RESET_DB` affecting only the active library.
- P1.4 `electron/storage.ts`: `readSettings` and `writeSettings` keep their signatures and combine shared settings with the active library's roots, so their ~28 callers do not change. Saving from library 2 keeps the default library's roots. When the library failed to open, roots are never saved. Make the write temp-and-rename, as its comment already claims.
- P1.5 Use the active folder in `electron/face-crop.ts` and in `getDatabaseLocation` (`electron/ipc/fs-handlers.ts`). Search for other `userData` uses and confirm each is meant to be shared.

### P2: Create, switch and remove

- Status: done
- Phase file: `P2-library-switching.md`
- Delivery: branch `feat/multiple-libraries-p2`, plan worktree, PR "Add library switching to the desktop app" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. The user chose auto-approved mode on 2026-12-25, so the recommended answer applies: removing hides a library and keeps its files, with a restore option. The default library cannot be removed

No UI yet. Steps:
- P2.1 `electron/ipc/library-profile-handlers.ts`, `preload.ts` and `src/shared/ipc.ts`: list, create, rename, remove and restore. Register them in `register-ipc-handlers.ts`. They must work when the database failed to open. The open library cannot be removed.
- P2.2 `electron/library-profiles/running-work.ts`: list active work from `pipelineScheduler.getSnapshot()`, the older job maps in `electron/ipc/state.ts`, and the TV broadcast. Switching with active work returns that list unless the caller confirms. Also protect writes into photo files (ratings, rotation, duplicate deletion), so that a restart cannot cut them.
- P2.3 `electron/library-profiles/restart-app.ts`: stop work, let file writes finish, save the new active library, then restart. Adds the switch operation, and `reopen` for "Try again" in P3.3. Handle these cases:
  - `electron-updater` installs a downloaded update on quit, so set `autoInstallOnAppQuit = false` before the restart
  - Linux AppImage needs `process.env.APPIMAGE` as the start path
  - in dev, `scripts/dev.mjs` stops Vite when Electron exits, so it restarts Electron on an agreed exit code
  - Playwright cannot follow a restart, so a test-only flag quits without starting again
- P2.4 `src/renderer/actions/library-profile-actions.ts`: one named action per operation, with tests.
- P2.5 Move recent albums out of `App.tsx` into `hooks/use-recent-albums-persistence.ts`, with a storage key per library. The default library keeps today's key.
- P2.6 E2E: let the fixture start the app again on the same data folder. New `library-profiles.spec.ts` through the API: an upgraded install keeps its data, two libraries do not see each other's folders, albums or people, and switching back restores the first.

### P3: Library switcher and management

- Status: done
- Phase file: `P3-library-ui.md`
- Delivery: branch `feat/multiple-libraries-p3`, plan worktree, PR "Keep separate libraries for different folders" into `dev`, one commit per confirmed step
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none. The user chose auto-approved mode on 2026-12-25, so the recommended answer applies: (1) it is called "Library" on screen; (2) a folder that is in, inside or above a folder of another library is blocked, and the message names that library

Steps (P3.1 to P3.3 each have a **check in the real app before the commit**):
- P3.1 (a: state and actions, b: UI) `components/library-profiles/LibrarySwitcher.tsx` in the top row of the sidebar, so that it shows in every section and in the collapsed sidebar. One library: only an icon. More: icon and name of the open library. Its menu lists the others and offers "New library" and "Manage libraries". A dialog warns that the app restarts and names any running work. A new library opens empty with the existing "Add library folder" button.
- P3.2 `components/library-profiles/LibraryManagementSection.tsx`, one line in `DesktopSettingsSection.tsx` (already 2133 lines): rename, remove, restore, and each library's data folder.
- P3.3 (a: overlay, b: notices) `startup/DatabaseStartupOverlay.tsx`: when a library cannot be opened, show the reason and path, with buttons to try again or open another library. **"Try again" restarts the app.** Retrying inside the running app would let the window save its empty folder list over the real one (P1 review round 2). Wrap long paths: today they spill outside the box (seen in the P1 check). Also show a notice when the library list was loaded from its backup, or when a library's folder list could not be read and changes to it are not being saved.
- P3.4 (a: main process, b: dialog) Folder overlap check in `electron/library-profiles/root-overlap.ts`. It runs before a folder is added, and again in `writeSettings`, which leaves out only new folders of another library. Tests: same folder, parent, child, similar prefix (`D:\Doc` and `D:\Docs`), letter case on Windows, links, removed libraries ignored.
- P3.5 New `library-profiles-ui.spec.ts`: create, switch, cancel with running work, blocked folder, failed library. Add both library specs to `test:e2e:ci-smoke`.
- P3.6 Docs: a new feature page in `docs/PRODUCT-FEATURES/11-settings-and-configuration/` plus updates to `04-app-data-locations.md`, `GLOSSARY.md`, `docs/END-USER-GUIDE/overview.md`, the desktop `AGENTS.md` and `docs/ROADMAP/desktop-media-database-location-and-profiles.md`. State that people are not shared, and that a file moved between libraries is analysed again.

### P4: Forget a removed folder's records

- Status: done
- Phase file: `P4-forget-folder-records.md`
- Delivery: branch `feat/multiple-libraries-p4`, plan worktree, PR "Offer to delete a removed folder's records" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. The user chose auto-approved mode on 2026-12-25, so the recommended answer applies: the phase is built. The delete option is opt-in and off by default

Steps:
- P4.1 `electron/lib/folder-scope.ts`: which paths belong to the removed folder. Files that another folder of the library covers keep their records.
- P4.2 `electron/db/media-item-cascade.ts`: one complete deletion for media items, also used by the existing purge, which misses five tables. A test fails when a new table has no decision.
- P4.3 `electron/db/forget-folder-records.ts`: count and delete one folder's records in small transactions, so that the window does not freeze. Never touches the original files.
- P4.4 Stop running work after asking, wait for file writes, IPC and progress.
- P4.5 State and actions in the window, no visible change.
- P4.6 **Check in the real app before the commit**: a new remove-folder dialog with an opt-in checkbox and the number of files. Default off.
- P4.7 E2E and product docs.

## Verification

- Each phase: the check command, plus the review named in the phase.
- P1: start with a **copy** of the real data folder through `EMK_DESKTOP_USER_DATA_PATH`. Folders, people, albums and search are unchanged and no file has moved. Never test on the original.
- P2 and P3: also run a packaged Windows build, because restart and update behaviour differ from dev. Create "Documents", add a folder, run a scan, switch back and forth, and switch during a scan.
- P3: rename a test library's database file, start the app, and confirm the recovery screen appears and no empty database is created.
- Not testable on this machine: restart of the Linux AppImage. The pull request says so.

## Open questions

None that block the whole plan. Questions per phase are listed above.

## Progress log

<!-- one line per phase event: date, phase, status, commits, PR, review result -->
- 2026-12-25: plan approved, worktree created from `dev` at bafb445, which already has Tailwind 4 and P3 of the navigation plan. P1 in progress
- 2026-12-25: user chose auto-approved mode. Recommended answers recorded for P2, P3 and P4
- 2026-12-25: baseline at bafb445: typecheck passes, 1333 desktop tests pass, only the 2 known `native-face-real-image` tests fail
- 2026-12-25: P1 in review. Steps f28cc08, 82b4ca3, 3c6fd1b, 8c4cf33, b1c487e. Typecheck, build and 43 smoke E2E tests pass. Checked on a copy of the real data (41,208 items): rows, people and folders unchanged, no list file created. With two libraries: folders stay apart, and a missing library folder gives an error and is not recreated
- 2026-12-26: P1 review round 1: no blocking findings, 7 points fixed in 44bf9b7. Round 2: no blocking findings, small follow-up P1.fix2. 43 smoke E2E tests and the data-copy check pass on 44bf9b7
- 2026-12-26: P1.fix2 done (bc8e675), all checks pass, pull request opened
- 2026-12-26: P1 done. CI green, PR 85 squash-merged into `dev` as 69e8d91. P2 started on `feat/multiple-libraries-p2`
- 2026-12-26: P2 phase file accepted by the lead under auto-approved mode, with its six deviations. The steps above were updated to match
- 2026-12-26: P2.1 to P2.6 done (77e2b99..14ad75a). Review round 1: one blocking finding (database reset carried over a restart). `dev` merged (e5cea40). Fix step started
- 2026-12-26: P2.fix (1a9450d) closes the blocking finding. Review round 2: no blocking findings, two small fixes in P2.fix2. Pull request opened
- 2026-12-26: P2 done. CI green, PR 87 squash-merged into `dev`. P3 started on `feat/multiple-libraries-p3`
- 2026-12-26: P3 phase file accepted by the lead under auto-approved mode, with its six deviations. The steps above were updated to match
- 2026-12-26: P3.1a to P3.6 done (c056bee..a6141f6). Packaged Windows check and data-copy check pass. Review round 1: one blocking finding, closed in P3.fix (26660be)
- 2026-12-26: `dev` (d5c4355) merged into P3. Review round 2: no blocking findings, four rare damaged-file points recorded in the phase file. Pull request opened
- 2026-12-26: P3 done. CI green, PR 89 squash-merged into `dev` as fef2984. P4 started on `feat/multiple-libraries-p4`
- 2026-12-26: P4 phase file accepted by the lead under auto-approved mode, with its six deviations. The steps above were updated to match
- 2026-12-26: P4.1 to P4.7 done (418c3f0..373f17f). Review rounds 1 and 2: three blocking findings, closed in P4.fix (f9929e6) and P4.fix2 (8a8ee9a). Round 3: no blocking findings, small P4.fix3. All checks and the data-copy run pass. This is the last phase, so the plan is done with the merge of its pull request
