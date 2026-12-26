# P2 — Create, switch and remove

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

This phase adds the operations on libraries: create, rename, remove, restore and switch. They can be called through `window.desktopApi.libraryProfiles`. There is no UI yet (P3), so a user notices nothing.

Decided by the user: removing hides a library, keeps its files and can be undone; the default library cannot be removed; at most 10 libraries; new ones live in `<userData>/libraries/<id>`.

Rules to follow: [CLAUDE.md](/CLAUDE.md) (section 3 on actions, file size limits, no `any`, cross-platform paths) and [desktop AGENTS.md](/apps/desktop-media/AGENTS.md). Read the Design section of [P1](./P1-library-storage.md) first. All paths are relative to `apps/desktop-media/` unless they start with `docs/`.

What P1 left:

- `resolveActiveLibrary` fixes the open library for the life of the process. Changing `activeLibraryId` in the list only affects the next start, so late saves from the window still go to the old library.
- `updateLibraryRegistry` reads the list again before every change, repairs it from the backup, and throws `LibraryRegistryError` when it cannot be read.
- IPC handlers are registered before the database opens, and stay registered when it fails.

Facts checked while planning (Windows, Electron 38):

- `app.exit(code)` skips `before-quit` and `will-quit`, but still sends `quit`. `electron-updater` installs a downloaded update on `quit` with exit code 0, and reads `autoInstallOnAppQuit` again at that moment.
- `app.relaunch()` followed by `app.exit(0)` starts one new process with the same arguments and environment, and `localStorage` survives.
- Exit code 75 travels from Electron through `pnpm exec` and `cmd.exe` to the `exit` event in `scripts/dev.mjs`.
- With Playwright, an IPC reply still arrives when the handler exits the app right after answering, and a second `app.close()` does no harm.
- `exiftool.end()` waits at most 2 seconds for a running write, then stops the process. Waiting writes are never run. So a restart must wait for writes before it calls `end()`.

## Design

### Shared types: `src/shared/library-profile-ipc.ts` (create, like `pipeline-ipc.ts`)

```ts
export const LIBRARY_PROFILE_IPC_CHANNELS = {
  list: "library-profiles:list",
  getOpenLibraryId: "library-profiles:get-open-library-id",
  create: "library-profiles:create",
  rename: "library-profiles:rename",
  remove: "library-profiles:remove",
  restore: "library-profiles:restore",
  switchTo: "library-profiles:switch-to",
  reopen: "library-profiles:reopen",
} as const;

export interface LibraryProfileSummary {
  id: string;
  name: string;
  /** Full path of the data folder. */
  folderPath: string;
  createdAt: string;
  removedAt: string | null;
  isDefault: boolean;
  /** The library of this run, also when its database failed to open. */
  isOpen: boolean;
}

export type LibraryProfileFailureReason =
  | "list-unavailable" | "save-failed" | "unknown-library" | "invalid-name" | "limit-reached"
  | "default-library" | "library-in-use" | "already-open" | "cannot-open" | "files-busy" | "restarting";
export interface LibraryProfileFailure {
  ok: false;
  reason: LibraryProfileFailureReason;
  /** Ready to show. */
  message: string;
  /** Only for "invalid-name". */
  nameProblem?: LibraryNameProblem;
}

export interface RunningWorkItem {
  id: string;
  kind: "job" | "tv-broadcast";
  label: string;
  state: "running" | "queued";
}

export type LibraryProfileListResult =
  | { ok: true; libraries: LibraryProfileSummary[]; canAddLibrary: boolean }
  | LibraryProfileFailure;
export type LibraryProfileResult = { ok: true; library: LibraryProfileSummary } | LibraryProfileFailure;
export type RestartResult = { ok: true } | LibraryProfileFailure;
export type SwitchLibraryResult =
  | RestartResult
  | { ok: false; reason: "running-work"; message: string; runningWork: RunningWorkItem[] };

export interface LibraryProfilesDesktopApi {
  list: () => Promise<LibraryProfileListResult>;
  /** null when the open library could not be determined. Reads no file. */
  getOpenLibraryId: () => Promise<string | null>;
  create: (name: string) => Promise<LibraryProfileResult>;
  rename: (libraryId: string, name: string) => Promise<LibraryProfileResult>;
  remove: (libraryId: string) => Promise<LibraryProfileResult>;
  /** Pass a name when the old one is taken by now. */
  restore: (libraryId: string, name?: string) => Promise<LibraryProfileResult>;
  /** The app exits shortly after `ok: true`. */
  switchTo: (libraryId: string, options?: { stopRunningWork?: boolean }) => Promise<SwitchLibraryResult>;
  /** "Try again": restarts to open the same library. Only when it failed to open. */
  reopen: () => Promise<RestartResult>;
}
```

`DesktopApi` in `src/shared/ipc.ts` gets one line: `libraryProfiles: LibraryProfilesDesktopApi`. Handlers always return a result and never reject. `list` includes removed libraries, in list order.

### Rules per operation

"Open" is the library of this process (`getActiveLibrary()`, `null` when that failed). "Next" is `activeLibraryId` in the list.

| Operation | Refused when |
|---|---|
| all that change the list | list unreadable: `list-unavailable` with the message of `LibraryRegistryError`; writing fails: `save-failed`; ID not listed: `unknown-library` |
| create | name not valid: `invalid-name`; 10 libraries: `limit-reached` |
| rename | name not valid; library removed: `unknown-library` |
| remove | default: `default-library`; library is open **or** next: `library-in-use`. Already removed: ok, nothing written |
| restore | 10 libraries; the given or stored name is not valid. Not removed: ok, nothing written, a given name is ignored |
| switch | removed: `unknown-library`; already open: `already-open`; it could not be opened (below): `cannot-open`; work is running and `stopRunningWork` is not true: `running-work`; file writes do not finish: `files-busy`; a restart has begun: `restarting` |
| reopen | the library is open and did not fail: `already-open`; a restart has begun: `restarting` |

- Checks on the list run **inside** the `updateLibraryRegistry` callback, on the list just read, and abort by throwing.
- `create` stores a `randomUUID()` ID, `dataDir` `libraries/<id>`, and `initializedAt: null`. It creates no folder and does not switch. The first start of the library creates the folder and the database.
- Without a list file, `list` shows what the first write would store, recovered libraries included.
- `cannot-open` when `findLibraryProblem` reports something (it checks the usable folder only for `activeLibraryId`, so pass a copy of the list with that set to the target), or when `initializedAt` is set and `hasDatabaseFile` is false or throws. Finding this before the restart keeps the user in a working library.

### Switching, in this order

`electron/library-profiles/switch-library.ts` runs these steps. A module flag makes a second call return `restarting`.

1. Check the target. Nothing has changed if this fails.
2. List the running work. Without `stopRunningWork`, return it.
3. Stop the work and wait up to 10 s. After that, go on: every database write is a transaction, so a job that hangs loses only its current item.
4. Refuse new writes into photo files, and wait up to 90 s for running ones. On timeout: `files-busy`.
5. Save the new `activeLibraryId`.
6. Return `ok: true` and call `restartApp()` without waiting for it.

If step 3, 4 or 5 fails, allow file writes again, clear the flag and return the failure. The list still names the old library. Stopped jobs stay stopped.

| Moment | Result |
|---|---|
| Crash before step 5 | Old library at the next start |
| Crash after step 5 | New library at the next start, as the user asked |
| Renderer saves settings after step 5 | Goes to the old library, because it stays the open one |

### Restart: `electron/library-profiles/restart-app.ts`

```ts
export type RestartMode =
  | { kind: "relaunch"; options?: { execPath: string; args: string[] } }
  | { kind: "exit"; code: number };
export function resolveRestartMode(input: {
  isPackaged: boolean; platform: NodeJS.Platform; env: NodeJS.ProcessEnv; argv: readonly string[];
  execPath: string;
}): RestartMode;
export async function restartApp(): Promise<void>;
```

`resolveRestartMode`, first match wins:

| Case | Mode |
|---|---|
| Packaged, Linux, `APPIMAGE` is set and `execPath` is inside `env.APPDIR` | relaunch with `execPath: env.APPIMAGE`, `args: argv.slice(1)` |
| Packaged | relaunch without options (NSIS, deb) |
| `EMK_E2E_QUIT_WITHOUT_RESTART=1` | exit 0 |
| `EMK_DEV_RESTART_EXIT_CODE` is an integer from 1 to 255 | exit with that code |
| else (`pnpm start`) | relaunch without options |

A packaged app never looks at the two `EMK_` variables, so they cannot act in production. `APPDIR` is checked because child processes inherit both AppImage variables: a deb install started from an AppImage terminal must not start that AppImage. `restartApp` resolves links in `APPDIR` first, because `execPath` has none.

`restartApp` always uses `app.exit`, never `app.quit`: one path for all cases, no window can cancel it, and dev needs an exit code. Call it only after `closeUserFileWrites()` gave `true`, because it cuts running writes into photo files. `reopen` is the exception, because no library is open. Because `before-quit` does not run, it does that work itself. From step 2 on, each line has its own `try`, a failure is logged, and nothing stops the exit:

1. Delete `EMK_DESKTOP_RESET_DB` from `process.env`. The next start inherits the environment, and would delete the database of the library it opens. `scripts/dev.mjs` starts Electron from its own environment, so it deletes the variable there too before it starts Electron again.
2. `disableUpdateInstallOnQuit()`. The next start finds the downloaded update again.
3. `releaseAllPowerSave()`.
4. `exiftool.end()`, at most 5 s.
5. `session.defaultSession.flushStorageData()`.
6. `waitForSettingsWrites()`, at most 5 s. Last, so that it includes late saves.
7. `app.relaunch(options)` when the mode says so, then `app.exit(code)`.

The TV broadcast has already ended in step 3 of the switch. `before-quit` in `main.ts` stays as it is.

### Running work

| Source | Still used by | Listed | Stopped with |
|---|---|---|---|
| `pipelineScheduler` | most of the UI | each running or queued bundle, with its `displayName` | `clearQueue()` |
| `runningMetadataScanJobs` | folder scans from the UI, automatic scans, **and** the scheduler with the same job ID | `triggerSource: "manual"`, unless the scheduler has that job ID | `cancelled` |
| `runningPathAnalysisJobs` | UI | yes | `cancelled` |
| `runningFaceClusteringJobs` | UI | yes | `cancelled` |
| `runningJobs`, `runningImageRotationJobs`, `semanticIndexJobRef` | only the API and E2E tests | yes | `cancelled`, and abort all controllers (`warmupController` too) |
| TV broadcast | UI | when active | the stop handler's code |

Automatic scans are stopped but not listed: they start again when the folder is opened. `runningFaceDetectionJobs` repeats entries of `runningJobs`, so it is ignored. Read-only statistics, "similar untagged" counts and model downloads end with the app, as when it is closed today.

### Writes into the user's files: `electron/lib/user-file-writes.ts`

```ts
/** null when the app is about to restart. Call the result once, after the write and its database update. */
export function beginUserFileWrite(): (() => void) | null;
/** Refuses new writes. True when all running ones ended in time. */
export function closeUserFileWrites(timeoutMs: number): Promise<boolean>;
export function reopenUserFileWrites(): void;
```

Three places write into photo files: star ratings, rotation, and deleting duplicates. Each takes a token **before** its first database change, so a refused write leaves the file and the database equal.

### Two app instances

P2 adds no single-instance lock. Today a user can open the app twice, and a lock would change that for everyone. Two instances are as safe as before: each keeps the library it started with, every change reads the list again, and files are replaced as a whole. The new danger is removing a library that another instance has switched to, so `remove` also refuses the "next" library. The last switch decides what opens next.

## Steps

### [x] P2.1 List, create, rename, remove and restore

- Files:
  - `src/shared/library-profile-ipc.ts` (create): as in Design.
  - `src/shared/ipc.ts` (change): the one line in `DesktopApi`.
  - `electron/library-profiles/library-checks.ts` (create): `findLibraryProblem(userDataPath: string, registry: LibraryRegistry): string | null`. Move the shared-folder and usable-folder checks here from `active-library.ts`, with the same messages. `active-library.ts` (change) calls it.
  - `electron/library-profiles/registry.ts` (change): export `loadLibraryRegistry(userDataPath: string): LibraryRegistry`: the stored list, or the one the first write would create. Writes nothing. Throws `LibraryRegistryError` on `failed`. `applyRegistryChange` uses the same code.
  - `electron/library-profiles/library-failures.ts` (create): `class LibraryOperationError extends Error { readonly failure: LibraryProfileFailure }`, `libraryFailure(reason, message, nameProblem?)`, `toLibraryFailure(error: unknown): LibraryProfileFailure` (own error: its failure; `LibraryRegistryError`: `list-unavailable`; else `save-failed`, logged with `console.error`). Messages:
    - unknown: `This library is no longer in the list.`
    - name: `Enter a name.` / `Use at most 60 characters.` (from the constant) / `Another library already has this name.`
    - limit: `You can have at most 10 libraries. Remove one first.` (from the constant)
    - default: `The default library cannot be removed.`
    - in use, open: `This library is open. Open another library first.` In use, next: `This library opens at the next start. Open another library first.`
    - save: `The change could not be saved: <error message>`
  - `electron/library-profiles/library-operations.ts` (create), no `electron` import:
    ```ts
    export function getOpenLibraryId(): string | null;
    export function listLibraries(userDataPath: string): LibraryProfileListResult;
    export async function createLibrary(userDataPath: string, name: string): Promise<LibraryProfileResult>;
    export async function renameLibrary(userDataPath: string, libraryId: string, name: string): Promise<LibraryProfileResult>;
    export async function removeLibrary(userDataPath: string, libraryId: string): Promise<LibraryProfileResult>;
    export async function restoreLibrary(userDataPath: string, libraryId: string, name?: string): Promise<LibraryProfileResult>;
    ```
    Any error in `listLibraries` is `list-unavailable`. `getActiveLibrary() === null` counts as the default library.
  - `electron/ipc/library-profile-handlers.ts` (create): `registerLibraryProfileHandlers(): void` for the first six channels. Arguments that are not strings become `""`, and a missing restore name stays `undefined`.
  - `electron/startup/register-ipc-handlers.ts` (change): call it right after `registerDatabaseStartupHandlers()`.
  - `electron/preload.ts` (change): `libraryProfiles`, one `invoke` per method. Add `switchTo` and `reopen` too, so that the type is complete; their handlers come in P2.3.
- Tests:
  - `electron/library-profiles/library-operations.test.ts` (real temp folders):
    - no list: `list` shows the default library as open and writes no file; with a library folder on disk it also shows "Recovered library"
    - create: list file written, name normalized, `initializedAt` null, no folder created, default entry protected when its database exists
    - each name problem; the 11th library; two creates started together at 9 libraries: one succeeds, one is `limit-reached`
    - rename the default, the open and another library; same name with other letter case; a removed or unknown ID
    - remove: default, open, next (changed in the file by "another instance"), another one, twice; every file of the library keeps its bytes
    - restore: at the limit; name taken, then with a new name; not removed
    - open state `failed`: all operations work
    - list loaded from the backup: a create works and repairs the list
    - list and backup damaged: each operation returns `list-unavailable` and both files keep their bytes
    - the write fails (mock `writeFileAtomic`): `save-failed`, list unchanged
  - `electron/library-profiles/library-checks.test.ts`: shared folder, folder of another OS, no problem. The tests in `active-library.test.ts` pass unchanged.
  - `electron/ipc/library-profile-handlers.test.ts` (mock `electron`): each channel is registered; arguments of the wrong type give a failure, not an error.
- Docs: none.
- Acceptance: check command green. The Electron-as-Node run of `electron/library-profiles` shows no skipped tests.
- Parallel: no

### [x] P2.2 Find and stop running work, and protect photo files

- Files:
  - `electron/lib/user-file-writes.ts` (create): as in Design.
  - `electron/ipc/media-item-mutation-handlers.ts` (change): take the token after the argument checks and before `updateMediaItemStarRatingInDb`. For `null` return `{ success: false, error: "The app is restarting." }`. Release it on every return and on an error. When the file write continues in the background, release it when `runEmbeddedWrite()` ends instead.
  - `electron/ipc/rotation-review-handlers.ts` (change): the same around `applyWrongRotationToMediaItem`.
  - `electron/pipelines/definitions/duplicate-marked-files-delete.ts` (change): the same around `runDuplicateMarkedFilesDelete`; for `null` throw `new Error("The app is restarting.")`. After a cancel it finishes the current file and ends.
  - `electron/ipc/tv-broadcast-handlers.ts` (change): export `stopTvBroadcastAndNotify(): Promise<TvBroadcastStatus>` with the code of the stop handler, and use it there.
  - `electron/library-profiles/running-work.ts` (create):
    ```ts
    export function listRunningWork(): RunningWorkItem[];
    /** True when all work ended in time. Never throws. */
    export async function stopRunningWork(timeoutMs: number): Promise<boolean>;
    ```
    Follows the table in Design. `stopRunningWork` stops the TV broadcast once, then repeats "cancel everything, check" every 100 ms until nothing is left, automatic scans included. The repeat also catches jobs that start when another one ends. Labels of the older jobs: `Scan folder metadata`, `Extract context from folder paths`, `Group faces by similarity`, `Analyze photos`, `Detect faces`, `Compute face embeddings`, `Detect wrongly rotated images`, `Build AI search index`, `TV broadcast`.
- Tests:
  - `electron/lib/user-file-writes.test.ts` (fake timers): closing with none running; waits for two; timeout gives `false`; refused while closed; works again after reopening; calling a token twice counts once.
  - `electron/library-profiles/running-work.test.ts` (mock `../ipc/state`, `../ipc/tv-broadcast-handlers`, `../tv-broadcast-server` and the scheduler): nothing running; each row of the table; a scheduler scan is listed once; an automatic scan is not listed but stopped; queued and running bundles; controllers are aborted; a job that starts during the stop is cancelled too; a job that never ends gives `false`; a failing TV stop does not throw.
  - `electron/ipc/media-item-mutation-handlers.test.ts` (create, mocks): while closed, the rating fails and the database function is not called; a background write holds the token until it ends, also when it fails; without a file write the token is released at once.
- Docs: `AGENTS.md`, new bullet under "Key Conventions", and the same in `.cursor/rules/desktop-media.mdc`: code that writes into the user's media files takes `beginUserFileWrite()` before its first database change.
- Acceptance: check command green. `pnpm test:e2e:star-rating:no-build` passes after a build. By hand: ratings, rotation and duplicate deletion work as before, on copies of photos.
- Parallel: no

### [x] P2.3 Switch and restart

- Files:
  - `electron/storage.ts` (change): export `waitForSettingsWrites(): Promise<void>`, which resolves when all reads and writes queued so far are done.
  - `electron/app-updater.ts` (change): export `disableUpdateInstallOnQuit(): void`. Sets `autoUpdater.autoInstallOnAppQuit = false`, only when `app.isPackaged`.
  - `electron/library-profiles/restart-app.ts` (create): as in Design.
  - `electron/library-profiles/switch-library.ts` (create), no `electron` import:
    ```ts
    export interface SwitchLibraryDeps {
      listRunningWork: () => RunningWorkItem[];
      stopRunningWork: (timeoutMs: number) => Promise<boolean>;
      restartApp: () => Promise<void>;
    }
    export async function switchLibrary(
      userDataPath: string, libraryId: string, options: { stopRunningWork: boolean }, deps: SwitchLibraryDeps,
    ): Promise<SwitchLibraryResult>;
    export function reopenLibrary(deps: Pick<SwitchLibraryDeps, "restartApp">): RestartResult;
    export function __resetSwitchLibraryForTesting(): void;
    ```
    Messages:
    - already open: `This library is already open.`
    - cannot open: the text of `findLibraryProblem`; `The database file of this library is missing or empty: <path>.`; or `The database file of this library could not be checked: <path> (<error code>).`
    - running work: `Switching stops the work that is running.`
    - files busy: `A photo or video file is still being written. Try again in a moment.`
    - restarting: `The app is already restarting.`
  - `electron/ipc/library-profile-handlers.ts` (change): `switchTo` and `reopen` with the real dependencies. `stopRunningWork` is true only for the value `true`.
  - `scripts/dev.mjs` (change): pass `EMK_DEV_RESTART_EXIT_CODE: "75"` to Electron only. Put the launch into `launchElectron()`. On `exit` with code 75 and no shutdown in progress, log one line, drop the old child from `children` and launch again; Vite keeps running. Any other code shuts down as today. `shutdown()` sets the "in progress" flag.
- Tests:
  - `electron/library-profiles/restart-app.test.ts` (mock `electron`, exiftool, storage and updater):
    - one case per row of the mode table; a packaged app with both variables set still relaunches; exit codes `0`, `abc` and `300` are ignored; AppImage keeps extra arguments
    - calls in the order of Design; each failing cleanup step still ends in one `app.exit`; an `exiftool.end()` that never ends does too (fake timers)
  - `electron/library-profiles/switch-library.test.ts` (real temp folders, fake dependencies):
    - good switch: the list names the new library, `restartApp` is called once, and only after the save
    - each refusal of the table leaves the list bytes unchanged and does not call `restartApp`
    - running work without and with the option; the work is stopped before the list is saved; work that does not stop in 10 s still switches
    - a file write that ends late is awaited; one that never ends gives `files-busy`, after which writes and a new switch are possible
    - the save fails: `save-failed`, writes allowed again, a second try works
    - a second call during the first: `restarting`
    - after the switch, `writeSettings` still stores folders in the **old** library
    - open library failed: switching to another one works; list loaded from the backup: works; list unreadable: `list-unavailable`, while `reopen` works
    - `reopen` with a working library: `already-open`
  - `electron/storage.test.ts` (add): `waitForSettingsWrites` waits for a save that has begun, and resolves when one failed.
- Docs: `AGENTS.md` and `.cursor/rules/desktop-media.mdc`: restart only through `restartApp()`, because `app.exit` skips `before-quit`; new cleanup for quitting goes into both.
- Acceptance: check command green. By hand, from the DevTools console with a temp data folder:
  - Dev, in `apps/desktop-media` with `EMK_DESKTOP_RENDERER_PORT=5300`: `const r = await desktopApi.libraryProfiles.create("Documents")`, then `await desktopApi.libraryProfiles.switchTo(r.library.id)`. Electron starts again with an empty library while Vite keeps running. Closing the window still ends `pnpm dev`.
  - Packaged Windows build (`pnpm run dist:win`, then the app in `release/artifacts/win-unpacked` with `EMK_DESKTOP_USER_DATA_PATH` and `EMK_DESKTOP_RUNTIME_ROOT_PATH` set to temp folders): switch both ways, and once during a scan with `{ stopRunningWork: true }`. Exactly one app runs afterwards, and no `exiftool` or `whisper-cli` process stays behind.
- Parallel: no

### [x] P2.4 Renderer actions

- Files: `src/renderer/actions/library-profile-actions.ts` (create), in the style of `tv-broadcast-actions.ts`: `type LibraryProfilesApi = Pick<DesktopApi, "libraryProfiles">` and one function per operation, with the API as first parameter: `listLibraries`, `createLibrary(api, name)`, `renameLibrary(api, libraryId, name)`, `removeLibrary(api, libraryId)`, `restoreLibrary(api, libraryId, name?)`, `switchLibrary(api, libraryId, options?)`, `reopenLibrary`. Each returns the result unchanged. Comment on `switchLibrary` and `reopenLibrary`: the app exits after `ok: true`.
- Tests: `library-profile-actions.test.ts`: each action passes its arguments and returns the result, failures included.
- Docs: none.
- Acceptance: check command green.
- Parallel: yes, with P2.5, after P2.1

### [x] P2.5 Recent albums per library

- Files:
  - `src/renderer/lib/recent-albums-storage.ts` (create): `recentAlbumsStorageKey(libraryId: string): string` (default: `desktop-media.recentAlbumIds.v1`; others: the same with `.<libraryId>` added), `readRecentAlbumIds(key: string): string[]` (`[]` for a missing or damaged value) and `writeRecentAlbumIds(key: string, ids: readonly string[]): void` (never throws).
  - `src/renderer/hooks/use-recent-albums-persistence.ts` (create): `useRecentAlbumsPersistence(store: DesktopStore): void`.
    - On mount, ask `libraryProfiles.getOpenLibraryId()`. Until it answers, nothing is read or written. For `null` or an error, nothing is stored in this run.
    - Then set `[...ids in the store, ...stored ids]` through `setRecentAlbumIds`, which removes duplicates and keeps 10. So an album opened during the wait is not lost.
    - After that, write on every change of `recentAlbumIds`. Ignore an answer that arrives after unmount.
  - `src/renderer/App.tsx` (change): call the hook. Remove the constant, the state, the selector and both effects.
- Tests:
  - `src/renderer/lib/recent-albums-storage.test.ts`: both keys; missing, damaged and non-array values; entries that are not strings; `setItem` throws.
  - `src/renderer/hooks/use-recent-albums-persistence.test.tsx`: default library reads and writes today's key; another library uses only its own; no storage access before the answer, for `null` and for an error; an album opened during the wait stays first; Strict Mode gives the same result.
- Docs: none.
- Acceptance: check command green. By hand: recent albums of an existing data folder are still there after the update.
- Parallel: yes, with P2.4, after P2.1

### [x] P2.6 E2E with two starts

- Files:
  - `tests/e2e/fixtures/app-fixture.ts` (change, no change in behaviour): export `MAIN_JS`, `resolveElectronExecutablePath`, and a new `createBaseAppEnv({ userDataPath, runtimeRootPath, ollamaBaseUrl })` with the variables that every launch sets. The fixture uses it.
  - `tests/e2e/fixtures/library-profiles-fixture.ts` (create): `test` with the fixture `libraryApp`:
    ```ts
    export interface LibraryTestApp {
      readonly userDataPath: string;
      /** Starts the app and waits until the database is "ready", or "failed" when expected. */
      start(expectedStage?: "ready" | "failed"): Promise<Page>;
      /** Fails when the switch is refused. Waits for the exit, then starts again and waits for "ready". */
      switchTo(libraryId: string, options?: { stopRunningWork?: boolean }): Promise<Page>;
      quit(): Promise<void>;
    }
    ```
    - One temp `userData` (prefix `emk-e2e-userdata-`), one temp runtime folder and one mock Ollama per test, kept over all starts and deleted at the end (`rmSync` with `maxRetries: 5`). Both folders are always set, so the user's real data and session are never touched.
    - Always set `EMK_E2E_QUIT_WITHOUT_RESTART=1`, `EMK_E2E_SKIP_PRODUCT_INTRO=1` and `EMK_E2E_SKIP_STARTUP_AI_MODELS_DOWNLOAD=1`.
    - `switchTo` registers `waitForEvent("close")` before the call. An error from `evaluate` counts only when the app does not close.
    - `saveRoots(page: Page, roots: string[]): Promise<void>` (exported): only after `ready`; saves `{ ...getSettings(), libraryRoots }` until three reads in a row show the roots, because the window's own first save can overwrite it.
  - `tests/e2e/library-profiles.spec.ts` (create).
- Tests, all through the API unless stated, with temp folders as roots:
  1. **An existing install keeps its data.** First start: no `libraries.json`. Save folder A, create an album and a person, and open the album in the UI. Create "Documents": the list has two libraries. Switch: folders, albums and people are empty, and there is no recent album. Save folder B and create an album. `library-settings.json` of the new library holds B, and `media-settings.json` still holds A. Switch back: folder A, the album, the person and the recent album are there, B is not. The default database is still directly in `userData`.
  2. **Running work needs a confirmation.** Start a TV broadcast on a free port. A switch returns `running-work` with the broadcast, the list bytes do not change, and the app still answers. With `stopRunningWork: true` it switches.
  3. **Remove and restore.** Removing the default or the open library is refused. Remove a library with an album: its files stay, and switching to it is refused. Restore it, switch, and the album is there.
  4. **A library that cannot be opened.** Quit, rename the open library's database file, start with `failed`. `list` works, `create` works, and switching to the default library gives `ready`. No new database was created.
- Docs: none. P3.6 writes the product docs.
- Acceptance, for the step and the whole phase:
  - The master plan's full check passes, and `pnpm exec playwright test --config playwright.config.ts tests/e2e/library-profiles.spec.ts` passes twice in a row. It joins `test:e2e:ci-smoke` in P3.5.
  - By hand on a **copy** of the real data folder, with `EMK_DESKTOP_USER_DATA_PATH` and `EMK_DESKTOP_RUNTIME_ROOT_PATH` set to copies or temp folders: create a library, switch there and back; folders, people, albums and search are unchanged. Do not rate, rotate or delete photos, because the copy points at the original files.
- Parallel: no

### [x] P2.fix Close the gaps found in review round 1

1. **Reset for one start only (blocking).** `EMK_DESKTOP_RESET_DB` must never reach a restarted app. `restartApp()` deletes it from `process.env` before anything else, and `scripts/dev.mjs` deletes it from its own environment before it starts Electron again. Tests: the variable is gone when `relaunch` or `exit` is called. Also check it with a real relaunch: a library with data, opened after a start with the variable set for another library, keeps its data.
2. **Photo-file protections.** Tests for rotation and for duplicate deletion: when writes are closed, nothing changes; the token is released after success and after an error.
3. **Order.** Test that the work is stopped before file writes are awaited: a token that only the fake `stopRunningWork` releases, and the switch gives `ok: true`.
4. **Updater.** Test `disableUpdateInstallOnQuit` with a mocked `autoUpdater`, packaged and not packaged.
5. **AppImage.** Use `APPIMAGE` only when `process.execPath` is inside `env.APPDIR`, because child processes inherit both variables. Pass `execPath` to `resolveRestartMode`.
6. **Rule.** The comment of `restartApp()` and the rule in `AGENTS.md` and `desktop-media.mdc` say that `closeUserFileWrites()` must have succeeded first. `reopen` is the exception, because no library is open.

- Tests: confirm by mutation that each new test fails when its rule is broken.
- Parallel: no

## Risks and edge cases

- **Folder scans in the running-work list (review N5, left open).** An incremental scan is not listed while it is still planning, so a switch at that moment ends it without asking. A scan that throws between registering and its `try` stays listed until the app restarts. The second is older than this plan. Neither loses data. Both need a change in `metadata-scan-handlers.ts`, which is a separate fix.

- **Stopped work after a failed switch.** If the list cannot be saved, the jobs are already stopped. The user agreed to stop them, and the list was read successfully just before, so this is rare.
- **Slow file writes.** ExifTool stops a write itself after 30 s and tries once more, so 90 s are enough. The app then never cuts a write: it cancels the switch.
- **Jobs that start late.** A job can still start between the end of `stopRunningWork` and the exit. It ends with the app, as when closing the app: database writes are transactions, and file writes are refused by then.
- **Very long rating queue.** `writeStarRatingToMediaFile` gives up after 90 s, queue time included. The token is then released although ExifTool may still hold the write, so a restart could drop it. The database has the rating. The limit existed before.
- **Normal quit.** `before-quit` still does not wait for `exiftool.end()`, as today. A rating given right before closing the app can miss the file. Not part of this plan.
- **Downloads.** A GeoNames download started in Settings, or a model download at startup, is cut by a restart, as when closing the app. It starts again later.
- **A downloaded update** is not installed by a switch. It is installed at the next normal quit.
- **AppImage and pending updates** cannot be tested on this machine. The pull request says so.
- **Conflicts with the other session** are likely in `App.tsx`, `src/shared/ipc.ts`, `electron/preload.ts` and `app-fixture.ts`. The edits there are kept to a few lines.

## Deviations from the master plan

Accepted by the lead on 2026-12-26 under the user's auto-approved mode.

No step was added or dropped. These details differ:

1. **Order in P2.3.** The master plan saves the new library first and then stops the work. Here the work stops first. Waiting for file writes can fail, and a list that already names the new library would then have to be changed back. It also makes the time between save and exit as short as possible.
2. **P2.1 and P2.3.** The switch handler moves to P2.3, because it needs P2.2 and the restart.
3. **P2.2** also protects writes into photo files, which the master plan does not mention. A restart could otherwise cut them.
4. **One more operation, `reopen`.** P3.3 needs "Try again" to restart the app, also when the list cannot be read and a switch is impossible.
5. **Own channel file** `library-profile-ipc.ts`, like `pipeline-ipc.ts`, instead of more lines in `ipc.ts` (2920 lines).
6. **P2.6** gets its own fixture file. The existing fixture keeps its behaviour, because every other spec depends on it.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Packaged Windows check of P2.3, 2026-12-26** (unpacked build of 568f0a6, temp folders, both test variables set to prove that they are ignored).

- Switching there and back restarts in about 2 s with exactly one app running. Folders and albums stay apart.
- During a metadata scan, the switch is refused without `stopRunningWork` and works with it.
- Six ratings followed at once by a switch: all five real JPEG files had the rating afterwards. The sixth test image is a PNG named `.jpg`, which ExifTool never writes. No ExifTool process and no temp file stayed behind.
- After closing the window, no process is left.
- Not checked: `whisper-cli` during a switch, the installed NSIS app, a pending update, AppImage.

**Gate, 2026-12-26** (14ad75a). Typecheck, build, unit tests (only the two known failures), 638 Electron-as-Node tests, 43 smoke E2E tests and `library-profiles.spec.ts` twice pass. Rotation and permanent duplicate deletion were checked in the real app on temp images in P2.2, and the dev switch in P2.3. On a copy of the real data (41,208 items): a library was created, switched to and back; row counts, 2 folders, 5 albums and 61 people unchanged. AI search was not run. Existing recent albums were not checked by hand, only by unit tests.

**Round 1** (69e8d91..14ad75a).

| Kind | Finding | Result |
|---|---|---|
| blocking | A switch repeats `EMK_DESKTOP_RESET_DB=1` and deletes the next library's database | P2.fix |
| nit 1 to 3 | Missing tests: two photo-file protections, stop order, updater switch | P2.fix |
| nit 4 | A deb install started from an AppImage terminal relaunches the wrong program | P2.fix |
| nit 5 | Folder scans can be missing from, or stuck in, the running-work list | Left open, see Risks |
| nit 6 | The restart rule does not mention file writes | P2.fix |

`dev` with the visual redesign (617a18a) was merged after round 1, without conflicts.

**Fix check** (1a9450d, real app starts on temp folders). The default library was started with the reset variable, then the app switched to a second library that held an album. Relaunch and `dev.mjs`: the variable was absent after the restart and the album was kept. With the fix removed, both paths lost it. 44 smoke E2E tests, `library-profiles.spec.ts` and the switch on the copy of the real data pass on the merged code.

**Round 2** (e5cea40..1a9450d). No blocking findings. Round 1 is closed, except nit 5, which was left open on purpose. The merge of `dev` lost nothing.

| Kind | Finding | Result |
|---|---|---|
| nit 1 | `APPDIR` with a link in its path is not recognised | Fixed by the lead in P2.fix2, with a test |
| nit 2 | "Restart to install" also passes the reset variable on (older than P2) | Fixed by the lead in P2.fix2, with a test |
| nit 3 | The real relaunch check was not recorded | Recorded above |
