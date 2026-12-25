# P1 — Per-library storage

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

This phase makes the main process able to work with one of several libraries. Each library has its own data folder, with its own database, folder list and face crops. There is no way to create or switch a library yet (P2) and no UI (P3). A user must notice nothing.

Rules to follow: [CLAUDE.md](/CLAUDE.md) (file size limits, no `any`, explicit return types, cross-platform paths, tests next to the source) and [desktop AGENTS.md](/apps/desktop-media/AGENTS.md).

All paths below are relative to `apps/desktop-media/` unless they start with `docs/`.

How the code worked before this phase:

- `electron/main.ts` sets `userData`, then `runDesktopLaunch` creates the window, registers IPC, shows the window, and only then opens the database.
- The renderer calls `getSettings` 50 ms after mount and may auto-save from 120 ms after mount. Both can happen before the database is open. An auto-save always sends the whole `AppSettings` object, including `libraryRoots`.
- `readSettings(userDataPath)` has about 28 callers. `writeSettings` has one, the `saveSettings` handler in `electron/ipc/fs-handlers.ts`.
- The comment on `writeSettings` promises temp file and rename, but the code calls `fs.writeFile` on the final path.
- `openDesktopDatabase` creates the folder and an empty database when they are missing.
- When the database fails to open, the launch sequence sends a `failed` event and `DatabaseStartupOverlay` covers the whole window with the error text. The renderer behind it still runs and can still auto-save.

**Running the database tests locally.** `better-sqlite3` is built for Electron in this worktree, so with plain Node the database tests are *skipped, not failed*. Run them with Electron as the Node runtime, from `apps/desktop-media`:

```bash
ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron.exe node_modules/vitest/vitest.mjs run electron/startup electron/storage.test.ts
```

The output must show no skipped tests, except the file link test in `atomic-file.test.ts`, which runs on Linux only.

## Design

### Files on disk

| File | Holds |
|---|---|
| `<userData>/libraries.json` | The library list. Absent on a default-only install, and P1 never creates it there |
| `<userData>/libraries.json.bak` | A valid backup: the previous list, or the current one after the first write and after `initializedAt` was set |
| `<userData>/libraries.json.damaged-<timestamp>` | A damaged list, kept when it was repaired |
| `<userData>/media-settings.json` | Shared settings, plus the default library's `libraryRoots` |
| `<data folder>/desktop-media.db`, `<data folder>/face-crops/` | Per library |
| `<data folder>/library-settings.json` | `{ "version": 1, "libraryRoots": string[] }`. Only for libraries other than the default |
| `<data folder>/library-settings.json.damaged-<timestamp>` | A damaged folder list, kept when a save replaced it |

```json
{
  "version": 1,
  "activeLibraryId": "default",
  "libraries": [
    { "id": "default", "name": "My library", "dataDir": ".", "createdAt": "<ISO>", "initializedAt": "<ISO or null>", "removedAt": null }
  ]
}
```

`dataDir` is stored **relative to `userData`**, with `/` as separator: `"."` for the default library, `"libraries/<id>"` for others. With absolute paths, a copy of the data folder would open the original's databases, and the plan verifies this phase on such a copy. An absolute path is also accepted, so that a custom location can be added later.

### `src/shared/library-profiles.ts` (types and pure rules, no Node imports)

```ts
export const DEFAULT_LIBRARY_PROFILE_ID = "default";
export const DEFAULT_LIBRARY_PROFILE_NAME = "My library";
export const MAX_LIBRARY_PROFILES = 10;
export const MAX_LIBRARY_NAME_LENGTH = 60;

export interface LibraryProfile {
  id: string;
  name: string;
  /** "." for the default library, else relative to userData with "/", or absolute. */
  dataDir: string;
  createdAt: string;
  /** Set after the database was opened successfully once. */
  initializedAt: string | null;
  removedAt: string | null;
}

export type LibraryNameProblem = "empty" | "too-long" | "duplicate";
export type LibraryNameValidation = { ok: true; name: string } | { ok: false; problem: LibraryNameProblem };

export function validateLibraryName(name: string, libraries: readonly LibraryProfile[], exceptId?: string): LibraryNameValidation;
export function canAddLibrary(libraries: readonly LibraryProfile[]): boolean;
```

- A valid name is normalized: NFC, whitespace runs become one space, trimmed. Length is checked after that.
- Duplicates are compared with `toLowerCase()`, against libraries that are not removed, skipping `exceptId`.
- `canAddLibrary` counts libraries that are not removed, the default included. P2 must run both checks again when it restores a library.
- Names never become folder names, so no characters are forbidden for file system reasons.

### `electron/lib/atomic-file.ts`

```ts
export const FILE_RETRY_DELAYS_MS = [20, 40, 80, 160];
export async function writeFileAtomic(filePath: string, contents: string, rename?: typeof fs.rename): Promise<void>;
/** Renames a damaged file to `<file>.damaged-<timestamp>`, with the same retries. */
export async function keepDamagedFile(filePath: string): Promise<void>;
```

Creates the parent folder, writes `<filePath>.<pid>.<uuid>.tmp`, flushes it with `sync()`, closes it, and renames it over the target. `EPERM`, `EACCES` and `EBUSY` from the rename are retried after 20, 40, 80 and 160 ms, because virus scanners on Windows hold files briefly. On final failure it deletes the temp file and throws; the old target stays as it was. The third parameter exists for tests.

A link is kept: when `lstat` finds a symbolic link, `realpath` gives its target, and the temp file and the rename happen there. When the file does not exist, the given path is used, so a link whose target is missing is replaced. Any other `lstat` or `realpath` error is thrown. A normal file does not depend on `realpath`.

### `electron/library-profiles/library-files.ts`

```ts
export const DATABASE_FILE_NAME = "desktop-media.db";
export const LIBRARY_SETTINGS_FILE_NAME = "library-settings.json";
export const LIBRARY_REGISTRY_FILE_NAME = "libraries.json";
export const LIBRARIES_FOLDER_NAME = "libraries";

export function isValidLibraryDataDir(dataDir: string): boolean;
export function resolveLibraryDataDir(userDataPath: string, dataDir: string): string;
export function isUsableLibraryFolder(folder: string, platform: NodeJS.Platform): boolean;
/** Equal for two spellings of one folder. */
export function getLibraryFolderKey(folder: string): string;
/** False for a missing, empty (0 bytes) or non-file entry. Other I/O errors are thrown. */
export function hasDatabaseFile(dataDir: string): boolean;
```

- `resolveLibraryDataDir`: `"."` returns `userDataPath` unchanged, character for character. An absolute `dataDir` (Windows or POSIX style) is returned unchanged. Otherwise the `/` segments are joined with `path.win32` when `userDataPath` contains a backslash or starts with a drive letter, else with `path.posix`.
- `isValidLibraryDataDir`: accepts `"."`, an absolute path, or `/`-separated segments. Rejects an empty string, NUL, a backslash or colon in a relative path (so also `C:folder`), and segments that are empty, `.` or `..`.
- `isUsableLibraryFolder`: on Windows a drive letter or a server path, elsewhere a leading `/`. `path.isAbsolute` is not enough, because on Windows it accepts `/mnt/x`.
- `getLibraryFolderKey` normalizes the path and drops separators at the end. Windows-style paths are also compared in lower case.
- `hasDatabaseFile` treats `ENOENT` and `ENOTDIR` as missing. An empty file counts as missing because SQLite would open it as a new database. A real one is never empty: switching to WAL writes the first page (checked: 4096 bytes).

### `electron/library-profiles/registry-format.ts` (pure)

```ts
export interface LibraryRegistry { version: 1; activeLibraryId: string; libraries: LibraryProfile[] }
export type ParsedLibraryRegistry =
  | { status: "ok"; registry: LibraryRegistry }
  | { status: "damaged" }
  | { status: "newer-version" };

export function isValidLibraryId(id: string): boolean;
export function parseLibraryRegistry(raw: string): ParsedLibraryRegistry;
/** Throws when the registry would not parse back as "ok". */
export function serializeLibraryRegistry(registry: LibraryRegistry): string;
export function createInitialRegistry(options: { now: string; defaultDatabaseExists: boolean }): LibraryRegistry;
```

The whole file is `damaged` when any of these fails, so that no library disappears silently: valid JSON object; `version` is 1 (an integer above 1 is `newer-version`); IDs are unique and match `/^[a-z0-9-]{1,64}$/`; names are not blank; dates parse, or are `null` where allowed; every `dataDir` is valid and unique; exactly one `default` entry, with `dataDir` `"."` and not removed, and no other entry uses `"."`; `activeLibraryId` names a listed library that is not removed. Duplicate names and more than 10 libraries are not damage.

### `electron/library-profiles/registry-read.ts` and `registry.ts` (I/O)

```ts
// registry-read.ts
export type LibraryRegistryFailureReason = "damaged" | "unreadable" | "newer-version";
export type LibraryRegistryReadResult =
  | { status: "missing" }
  | { status: "loaded"; registry: LibraryRegistry; source: "primary" | "backup" }
  | { status: "failed"; reason: LibraryRegistryFailureReason; message: string };

export class LibraryRegistryError extends Error { readonly reason: LibraryRegistryFailureReason }

/** Synchronous, because the active library must be known before the window exists. */
export function readLibraryRegistry(userDataPath: string): LibraryRegistryReadResult;
export function getRegistryPaths(userDataPath: string): { primary: string; backup: string };

// registry.ts
export async function updateLibraryRegistry(userDataPath: string, change: (registry: LibraryRegistry) => LibraryRegistry): Promise<LibraryRegistry>;
export async function markLibraryInitialized(userDataPath: string, libraryId: string, now: string): Promise<void>;
```

Reading:

| `libraries.json` | `.bak` | Result |
|---|---|---|
| missing | missing | `missing` |
| valid | any | `loaded`, `primary` |
| damaged or missing | valid | `loaded`, `backup`, with a `console.warn` |
| damaged or missing | damaged, or missing when the primary is damaged | `failed`, `damaged` |
| newer version | any | `failed`, `newer-version`; the backup is not used |
| any I/O error except `ENOENT` | any | `failed`, `unreadable`; the backup is not used, because an older list could later overwrite a good one |

A backup with a newer version, or one that cannot be read, gives the matching `failed` result.

`updateLibraryRegistry` runs one update at a time through an in-process promise chain, like `withSettingsLock`:

1. Read. On `failed`, throw `LibraryRegistryError` and write nothing.
2. On `missing`, start from `createInitialRegistry` with `defaultDatabaseExists: hasDatabaseFile(userDataPath)` and add the library folders found on disk (see below).
3. Call `change`. If it returns the same object, write nothing.
4. Serialize, then write by source. All writes use `writeFileAtomic`.

| Source | Writes, in this order |
|---|---|
| none | the primary, then the same text to `.bak`. If only `.bak` fails, the change is saved and a warning is logged |
| `primary` | the current primary text to `.bak`, then the primary |
| `backup` | rename an existing damaged primary with `keepDamagedFile`, then the primary. `.bak` stays |

`markLibraryInitialized` does nothing when the list is missing, the ID is unknown, or `initializedAt` is already set. It must never create the list. For both sources it writes the **new** text to `.bak`, before the primary, so that the missing-database protection survives a fallback.

### `electron/library-profiles/library-recovery.ts`

```ts
export function findUnlistedLibraries(userDataPath: string, now: string): LibraryProfile[];
export function warnAboutUnlistedLibraries(userDataPath: string, now: string): void;
```

Used only when both list files are gone. Each `<userData>/libraries/<id>/` with a valid ID and a database file becomes "Recovered library", "Recovered library 2" and so on, sorted by ID, with `createdAt` and `initializedAt` set to now. A folder named `default` is skipped with a warning. An I/O error stops the update, so that no library is left out silently. At startup the app only logs a warning and never fails because of it.

**Where `initializedAt` of the default library comes from.** Without a list there is nowhere to record it, so a missing database is created as today. When P2 first writes the list, step 2 sets it to the current time if a database file exists at that moment, else `null`. From then on the default library is protected like any other.

### `electron/library-profiles/active-library.ts`

```ts
export interface ActiveLibrary {
  status: "resolved";
  userDataPath: string;
  profile: LibraryProfile;
  /** Resolved data folder. Equals userDataPath for the default library. */
  dataDir: string;
  /** False when there is no libraries.json. */
  listed: boolean;
  /** The file the list came from. "backup" means that libraries.json is damaged or missing. */
  source: "none" | "primary" | "backup";
}
export interface ActiveLibraryFailure {
  status: "failed";
  userDataPath: string;
  reason: LibraryRegistryFailureReason;
  message: string;
}
export type ActiveLibraryState = ActiveLibrary | ActiveLibraryFailure;
export type LibraryOpenState = "pending" | "open" | "failed";

export function resolveActiveLibrary(userDataPath: string): ActiveLibraryState;
export function getActiveLibrary(): ActiveLibraryState | null;
export function getActiveLibraryDataDir(userDataPath: string): string;
export function setActiveLibraryOpenState(state: LibraryOpenState): void;
export function getActiveLibraryOpenState(): LibraryOpenState;
/** From now until the app restarts, a save leaves the stored folder list alone. */
export function protectActiveLibraryRoots(): void;
export function isActiveLibraryRootsProtected(): boolean;
export function __resetActiveLibraryForTesting(): void;
```

- `resolveActiveLibrary` never throws. An unexpected error becomes `failed` with reason `unreadable`. A failure is logged with `console.error`. After a success, later calls return the same object. After a failure, a later call tries again. P3 does not use this: "Try again" restarts the app.
- `getActiveLibrary()` is `null` until resolved. **`null` means the default library everywhere**, which keeps tests and scripts that pass a temp folder working.
- `getActiveLibraryDataDir(userDataPath)` returns `userDataPath` for `null`, `dataDir` when resolved, and throws the failure message when resolving failed.
- Resolving fails with reason `damaged` when two listed libraries, removed ones included, use the same folder, or when the active library's folder cannot be used on the running OS:
  - `The libraries "<name>" and "<name>" use the same folder: <folder>. Nothing was changed.`
  - `The folder of the library "<name>" cannot be used on this computer: <folder>. Nothing was changed.`
- For a missing list, `profile` is a default profile built in memory with `initializedAt: null`.

### Which roots are read and written

| Active library | Read `libraryRoots` from | Save `libraryRoots` to |
|---|---|---|
| `null` | `media-settings.json` | `media-settings.json` |
| Default, open state `pending` or `open` | `media-settings.json` | `media-settings.json` |
| Default, `failed` to open | `media-settings.json` | nowhere |
| Other, `open`, not protected | its `library-settings.json` | its `library-settings.json` |
| Other, `pending`, `failed` or protected | its `library-settings.json` | nowhere |
| Could not be resolved | `[]` | nowhere |

"Nowhere" means the other settings are still saved, and the roots already on disk stay. The default library may save while `pending` because E2E helpers save settings early today. Another library may not, because its folder could turn out to be missing and the save would create it. The startup overlay covers the window in that state, so no user change is lost.

`electron/library-profiles/library-settings-file.ts` reads and replaces `library-settings.json`:

| File | Roots read | Next save |
|---|---|---|
| missing | `[]` | writes it |
| valid | its roots | replaces it when the roots differ |
| damaged | `[]`, with a warning | renames it with `keepDamagedFile`, then writes. If the rename fails, the save fails |
| valid, but read as damaged earlier in this run and not replaced since | its roots | nowhere until the app restarts ("protected"), unless the roots are equal |
| I/O error after the retries of `FILE_RETRY_DELAYS_MS` | `[]`, with a warning | nowhere until the app restarts ("protected") |
| version above 1 | `[]`, with a warning | nowhere until the app restarts ("protected") |

A later good read does not lift the protection, because the renderer keeps the folders of its first read and saves them again. The read right before a save follows the same table. Once protected, the file is read without retries.

### Order at startup

`setPath("userData")` → `setName` → `resolveActiveLibrary` → window → IPC → open the database → open state `open` → `initializedAt` → `ready`. A failed resolve is thrown by `initializeDesktopDatabaseForLaunch`, so the existing overlay shows the message.

None of the new modules may import `electron`. They receive `userDataPath`.

## Steps

### [x] P1.1 Add the plan and the library list

- Files:
  - `docs/IMPLEMENTATION-LOG/features/2026-12_multiple-libraries/master-plan.md` and `P1-library-storage.md` (create, already in the folder): commit them with this step.
  - `src/shared/library-profiles.ts` (create): as in Design.
  - `electron/lib/atomic-file.ts` (create): `writeFileAtomic`.
  - `electron/library-profiles/library-files.ts` (create): file names, `isValidLibraryDataDir`, `resolveLibraryDataDir`, `hasDatabaseFile`.
  - `electron/library-profiles/registry-format.ts` (create): parse, serialize, initial list.
  - `electron/library-profiles/registry.ts` (create): read, update, mark as initialized. Failure messages, with the full path filled in:
    - damaged: `The list of libraries is damaged and has no usable backup: <path>. Nothing was changed.`
    - unreadable: `The list of libraries could not be read: <path> (<error code>).`
    - newer version: `The list of libraries was written by a newer version of the app: <path>. Update the app to open it.`
- Tests:
  - `src/shared/library-profiles.test.ts`: name trimmed and whitespace collapsed; empty and blank; 60 and 61 characters; duplicate with other letter case; own name allowed through `exceptId`; name of a removed library allowed; limit at 9, 10, and 10 with one removed.
  - `electron/lib/atomic-file.test.ts`: creates missing folders; replaces existing content; leaves no `.tmp` file; a rename that fails twice with `EBUSY` and then works succeeds; a rename that always fails throws, keeps the old content and removes the temp file; an error such as `ENOSPC` is not retried.
  - `electron/library-profiles/library-files.test.ts`: `"."` returns the input unchanged; `C:\Users\me\data` with `libraries/abc` gives `C:\Users\me\data\libraries\abc` on every OS; `/home/me/data` gives a POSIX path; absolute Windows and POSIX values pass through; each rejected `dataDir` form; `hasDatabaseFile` for a missing folder, missing file, empty file, folder with that name, and a non-empty file.
  - `electron/library-profiles/registry-format.test.ts`: round trip; one case per damage rule; `version: 2` is `newer-version`; duplicate names and 11 libraries still parse; serializing an invalid list throws; the initial list with and without a database.
  - `electron/library-profiles/registry.test.ts` (real temp folders): one case per row of the read table; for `unreadable`, make `libraries.json` a folder; both files damaged, then an update: throws and both files keep their exact bytes; first update without a list creates it with `initializedAt` set or `null` depending on the database file, and no `.bak`; second update writes the previous text to `.bak`; an update after loading from the backup repairs the primary and keeps `.bak`; returning the same object writes nothing; two updates started together both survive; `markLibraryInitialized` without a list creates no file, and never changes a value that is already set.
- Docs: none besides the plan files.
- Acceptance: `pnpm typecheck` and `pnpm test` pass. No production code imports the new modules yet. Every new source file is at most 150 lines.
- Parallel: no

### [x] P1.2 Resolve the active library at startup

- Files:
  - `electron/library-profiles/active-library.ts` (create): as in Design.
  - `electron/main.ts` (change): call `resolveActiveLibrary(app.getPath("userData"))` at module level, directly **after** the `app.setName` / `setAppUserModelId` block and before `app.whenReady()`. Not before `setName`: nothing in our code reads `userData` earlier today, and the default folder can depend on the app name. Add a comment that says so. The file stays under 100 lines.
- Tests: `electron/library-profiles/active-library.test.ts`, with `__resetActiveLibraryForTesting` in `afterEach`:
  - before resolving, `getActiveLibrary()` is `null` and the data folder is the folder passed in
  - no list: default profile, `listed: false`, `dataDir` identical to `userDataPath`, and the folder is still empty afterwards
  - a list with a second library active: its folder, `listed: true`, and no folder is created
  - damaged list without a backup: `failed`, no throw, `getActiveLibraryDataDir` throws the message
  - damaged list with a good backup: the backup's active library
  - after success, a changed file does not change the result; after failure, a repaired file resolves on the next call
  - open state starts as `pending` and returns what was set
- Docs: none.
- Acceptance: check command green. By hand: `pnpm dev` with `EMK_DESKTOP_USER_DATA_PATH` set to an empty temp folder starts as before, and no `libraries.json` appears.
- Parallel: no

### [x] P1.3 Open the active library's database

- Files:
  - `electron/library-profiles/library-files.ts` (change): add `class MissingDatabaseFileError extends Error { readonly dbPath: string }` with the message `The database file of this library is missing or empty: <dbPath>. The app did not create a new one.`
  - `electron/db/client.ts` (change):
    - Export `interface OpenDatabaseOptions { mustExist?: boolean }`. Add it as an optional last parameter to `openDesktopDatabase`, `initDesktopDatabase(dataDir, options?)` and `initDesktopDatabaseWithProgress(dataDir, onStage, options?)`. Rename the `userDataPath` parameters to `dataDir`. Existing calls stay valid.
    - In `openDesktopDatabase`: `const refuseToCreate = options.mustExist === true && process.env.EMK_DESKTOP_RESET_DB !== "1"`. When it is true, throw `MissingDatabaseFileError` if `hasDatabaseFile(dataDir)` is false, **before** `mkdirSync`. Pass `{ fileMustExist: refuseToCreate }` to `new Database`. Use `DATABASE_FILE_NAME`.
  - `electron/startup/initialize-database.ts` (change): keep `initializeDesktopDatabaseForLaunch(userDataPath, onStage)`.
    1. If the active library is `failed`, throw `new Error(message)` without sending a stage.
    2. Open `getActiveLibraryDataDir(userDataPath)` with `mustExist` true when the active profile has `initializedAt`.
    3. Run the existing setup. `setSemanticIndexDebugLogPath` keeps receiving `userDataPath` (see P1.5).
    4. Set the open state to `open`. When the library is `listed` and has no `initializedAt`, await `markLibraryInitialized`. If that fails, log a warning and continue; the next start tries again.
    5. Send `ready`.
    - Any error in steps 2 to 5 sets the open state to `failed` and is thrown again.
- Tests: `electron/startup/initialize-database.test.ts` (extend; reset the active library in `afterEach`; write lists with `serializeLibraryRegistry`):
  - no list: the database is created in `userData`, and neither `libraries.json`, `.bak` nor `libraries/` exists afterwards
  - no list and the database deleted between two starts: created again, as today
  - second library, first open: the database is in its folder, `initializedAt` is now set, the default library's entry is unchanged, and no database appears in `userData`
  - second library, reopen: data written earlier is still there and `initializedAt` keeps its value
  - `initializedAt` set and the file missing, the folder missing, or the file empty: rejects with `MissingDatabaseFileError`, creates nothing, no `ready`, open state `failed`
  - listed default library with `initializedAt` set and its file missing: rejects too
  - `EMK_DESKTOP_RESET_DB=1` with the second library active: its rows are gone, the default library's file keeps its bytes; the same with the second library's file missing: created. Restore the variable after each test
  - unresolvable list: rejects with the list's message, sends no stage, creates no database
  - the list cannot be updated after a good open (inject by mocking `markLibraryInitialized` to reject): `ready` is still sent
  - existing tests pass unchanged
- Docs: none.
- Acceptance: check command green, and the Electron-as-Node test run above shows these tests as passed, not skipped. By hand: in a temp data folder, write a list with a second library that is active and has `initializedAt` set but no files. The app shows "Could not open the database" with the path, and no folder is created.
- Parallel: no

### [x] P1.4 Keep each library's folders apart

- Files:
  - `electron/library-profiles/library-roots.ts` (create):
    ```ts
    export type LibraryRootsTarget =
      | { kind: "shared" }
      | { kind: "library-file"; filePath: string }
      | { kind: "keep" };
    export function getLibraryRootsWriteTarget(): LibraryRootsTarget;
    export async function readActiveLibraryRoots(sharedRoots: string[]): Promise<string[]>;
    export async function writeLibraryRootsFile(filePath: string, roots: string[]): Promise<void>;
    ```
    Follows the roots table in Design. `readActiveLibraryRoots` returns `[]` for a missing file, and for a damaged or unreadable one also logs a warning; it never throws. `writeLibraryRootsFile` skips the write when the stored roots are equal, else uses `writeFileAtomic`.
  - `electron/storage.ts` (change), signatures unchanged:
    - `readSettingsLocked`: compute the shared roots as today, then `libraryRoots: await readActiveLibraryRoots(sharedRoots)`.
    - `writeSettingsLocked`: get the target inside the lock. For `library-file`, write that file first. For `library-file` and `keep`, put the roots already stored in `media-settings.json` into the shared object instead of `settings.libraryRoots`; a missing or unparsable file gives `[]`, and any other read error is thrown before anything is written to `media-settings.json`. Write it with `writeFileAtomic`.
    - Do not mutate the `settings` argument: `fs-handlers.ts` broadcasts it afterwards.
    - Correct the comments: `writeSettings` is now really atomic. The E2E log `settings-writes.log` stays in `userData`.
- Tests:
  - `electron/library-profiles/library-roots.test.ts`: one case per row of the roots table, for reading and for the write target; missing, damaged and unreadable (`library-settings.json` is a folder) files; non-string entries dropped; equal roots do not rewrite the file.
  - `electron/storage-library-roots.test.ts` (create; `storage.test.ts` is already 252 lines):
    - second library open: saving roots `[B]` and a changed `sidebarCollapsed` leaves the default's `[A]` in `media-settings.json`, stores the shared change there, and reading gives `[B]`
    - then resolving the default library in the same folder reads `[A]` and the shared change
    - second library `pending` or `failed`: saving `[]` changes no roots anywhere, creates no library folder, and still saves the other settings
    - default library `failed` to open: saving `[]` keeps `[A]`
    - list not resolvable: reading gives `[]`, and saving that whole object back keeps `[A]`
    - default library `pending`: roots are saved
    - the passed settings object is not changed, and no `.tmp` file remains
    - Windows-style and POSIX-style roots come back exactly as saved, on every OS
  - `electron/storage.test.ts`: unchanged and passing. This proves that "no active library" still means the default.
- Docs: none.
- Acceptance: check command green. By hand on a default-only temp data folder: add a folder, restart, and it is still there; only `media-settings.json` holds it.
- Parallel: yes, with P1.5, after P1.3

### [x] P1.5 Move the remaining per-library paths and check the rest

- Files:
  - `electron/face-crop.ts` (change): `getFaceCropsDir()` joins `getActiveLibraryDataDir(app.getPath("userData"))` with `face-crops`.
  - `electron/library-profiles/database-location.ts` (create): `getActiveDatabaseLocation(userDataPath: string): { databaseFolderPath: string | null; dbPath: string | null }`. Both are `null` when the active library could not be resolved, so the settings card shows its existing "Not available" text.
  - `electron/ipc/fs-handlers.ts` (change): the `getDatabaseLocation` handler spreads that result and uses `DATABASE_FILE_NAME`. `userDataPath` keeps meaning the shared app data folder.
  - `src/shared/ipc.ts` (change): in `DatabaseLocationInfo`, add `databaseFolderPath: string | null` and make `dbPath` `string | null`.
  - `src/renderer/components/DesktopSettingsSection.tsx` (change, no other edits): replace the inline state type with `DatabaseLocationInfo | null`, and show `databaseFolderPath` instead of `userDataPath` under "Database folder". The text on screen is the same for the default library.
  - Audit: run `grep -rn 'getPath("userData")' electron` and compare with this list. Report anything new in the step result; do not change it silently.

    | Use | Verdict |
    |---|---|
    | All `readSettings` / `writeSettings` calls | Correct as they are. Storage chooses the roots |
    | `main.ts` | Correct: input for resolving |
    | `face-crop.ts`, database location | Per library, changed here |
    | `settings-writes.log` (`storage.ts`, `media-item-mutation-handlers.ts`) | Shared, E2E only |
    | `semantic-index-debug.log` | Shared, developer only (`EMK_SEMANTIC_DEBUG_LOGS=1`) |
    | `folder-face-stats-worker-host.ts` | Correct: takes the path from the open database |
    | `app-paths.ts` (models, GeoNames, cache, session data) | Shared; built from `appData`, not `userData` |

- Tests:
  - `electron/face-crop.test.ts` (create): no active library gives `<userData>/face-crops`; a second library gives its own folder; saving and deleting a crop for the second library leaves a file with the same ID in the default folder untouched; a failed library throws.
  - `electron/library-profiles/database-location.test.ts` (create): default, second and failed library.
- Docs: `apps/desktop-media/AGENTS.md`, section "SQLite Database", and the matching list in `.cursor/rules/desktop-media.mdc`: files that belong to one library go under `getActiveLibraryDataDir()`, never directly under `userData`. Another session is adding code to `dev`, so the rule must exist before P3. Product docs wait for P3.6, because users see no change.
- Acceptance, for the step and the whole phase:
  - The master plan's full check passes, including `pnpm build` and `test:e2e:ci-smoke`. Compare local failures with `dev` first.
  - By hand on a **copy** of the real data folder, made while the app is closed, through `EMK_DESKTOP_USER_DATA_PATH`: folders, people, albums, face crops and search are unchanged; there is no `libraries.json`; no file moved. Only look. Do not rate, tag, rotate or edit photos, because the copy still points at the original photo files.
  - By hand in a temp data folder with a hand-written list and a second library active: add a folder, close the app, set `activeLibraryId` to `default`, start again. The folder shows only in the second library, and Settings shows each library's own database folder.
- Parallel: yes, with P1.4, after P1.3

### [x] P1.fix Close the gaps found in review round 1

Decisions by the lead under the user's auto-approved mode. They enforce the approved rule that nothing is lost silently.

1. **Failed read of `library-settings.json`.** The renderer keeps the folders of its first read, so a later successful read must not lift the protection.
   - I/O error: retry with the delays of `writeFileAtomic`. If it still fails, the write target is `keep` until the app restarts, with a log line. Folders added in that session are not stored; P3 shows this.
   - Version above 1: `keep` until the app restarts, without retries.
   - Damaged content: waiting does not repair it, and `keep` would block adding folders for good. Read it as `[]`. The next save first renames it to `library-settings.json.damaged-<timestamp>`, then writes. If that rename fails, the save fails and nothing is replaced.
   - Missing file: "no folders yet", as before.
2. **Backup of the list.**
   - The first write of `libraries.json` also writes `.bak`. `markLibraryInitialized` writes the new text to `.bak` as well, so the missing-database protection survives a fallback.
   - Before a damaged `libraries.json` is repaired, it is kept as `libraries.json.damaged-<timestamp>`.
   - `ActiveLibrary` gets `source: "none" | "primary" | "backup"`, so that P3 can tell the user.
3. **Both list files gone.** The app still starts with the default library, with a warning in the log. When the list is next written, each `<userData>/libraries/<id>/` with a valid ID and a database file is added back as "Recovered library", "Recovered library 2" and so on, with `initializedAt` set. A folder named `default` is skipped, with a warning. A library that was removed earlier also comes back, because nothing records the removal any more.
4. **Weak test.** The "roots cannot be read" test uses a real file and one simulated `EBUSY`, and compares bytes.
5. **Two libraries, one folder.** Resolving fails when two listed libraries resolve to the same folder, ignoring letter case for Windows paths. Removed libraries count too. Reason `damaged`, with its own message.
6. **Path from another OS.** Resolving fails when the active library's folder is not absolute on the running OS. On Windows that needs a drive letter or a `\\server` path, because Node also accepts `/mnt/x`. Pure path functions stay testable for both styles.
7. **Symlinked settings.** `writeFileAtomic` writes to the link's target. It falls back to the given path when the file does not exist, so a link whose target is missing is still replaced. The test simulates `realpath`, because this machine cannot create file links; a real-link test runs on Linux only.

- Tests: one regression test per point that fails without the fix.
- Files: `registry.ts` is at its size limit, so split it by concern. No source file over 150 lines.
- Parallel: no

### [x] P1.fix2 Follow-up to review round 2

1. A damaged `library-settings.json` that reads as valid later in the same run is not overwritten: the save calls `protectActiveLibraryRoots()` instead. The memory of the damaged read is cleared after a successful replace.
2. The test "saves nothing when a damaged list cannot be kept" rejects only renames to `.damaged-`.
3. New registry tests: a failed `.damaged-` rename and a failed `.bak` rename (source `primary`) leave the files unchanged; an I/O error while listing library folders stops the update.
4. `writeFileAtomic` calls `lstat` first and `realpath` only for a symbolic link, so normal saves do not depend on `realpath`.
5. When the roots are already protected, they are read once without retries.

- Tests: one regression test per behaviour change, failing without it.
- Parallel: no

## Risks and edge cases

- **Failed default library.** Today an auto-save while the database is broken still writes the roots. From P1.4 on it does not. This is the only intended behaviour change for existing installs.
- **Deleted database without a list.** It is still recreated empty, as today, because nothing records that it existed. Protection starts when P2 writes the list.
- **Unreadable `library-settings.json`.** The library shows no folders, and folders added in that session are not stored. The file itself is safe. `media-settings.json` still has the old weakness: after a failed read, a save can store empty folders for the default library, as today.
- **Temp file and rename.** A program that keeps `media-settings.json` open can now block a save where a direct write worked. The retries cover short locks. After that the save fails and the old file stays.
- **Two app instances.** The app has no single-instance lock. Two instances can already overwrite each other's settings, and the same applies to the list. The unique temp file names prevent mixed content. P2 must consider this for switching.
- **E2E in P2.** Tests that open a second library must wait for `ready` before they save `libraryRoots`.
- **`crop_path` in the database is absolute.** In a copied data folder it still names the original. Reading and deleting crops goes through `getCropFilePath`, so the original is not touched.

## Deviations from the master plan

No step was added, dropped or changed in scope. These details differ:

1. `dataDir` is stored relative to `userData`, not as a full path, so that a copied data folder never opens the original's databases.
2. `resolveActiveLibrary` runs after `app.setName`, not directly after `setPath("userData")`, so that the default folder cannot change.
3. File size limits split the code into more files than the master plan names: `atomic-file.ts`, `library-files.ts`, `registry-format.ts`, `registry-read.ts`, `library-recovery.ts`, `library-roots.ts`, `library-settings-file.ts` and `database-location.ts`.
4. P1.5 also changes one type and one line of the settings card, because it shows `userDataPath` as "Database folder".
5. P1.5 adds one rule to the desktop `AGENTS.md` and its Cursor copy. The rest of the docs stays in P3.6.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Gate, 2026-12-25.** Typecheck, build and 43 smoke E2E tests pass. By hand on a copy of the real data (41,208 items): row counts, people and folders unchanged, no list file, no moved files. Folders were not opened and search was not run. With a hand-written list and two libraries: databases and folders stay apart, and a missing library folder shows the error and is not recreated.

**Round 1** (bafb445..b1c487e). No blocking findings.

| # | Kind | Finding | Result |
|---|---|---|---|
| 1 | plan | One failed read of `library-settings.json` can empty the folder list on the next auto-save | P1.fix |
| 2 | plan | The backup list lacks the latest `initializedAt`, and a damaged list is overwritten | P1.fix |
| 3 | plan | With both list files gone, other libraries disappear silently | P1.fix |
| 4 | nit | A test proves nothing on Linux | P1.fix |
| 5 | nit | Two libraries can point to one folder | P1.fix |
| 6 | nit | An absolute path from another OS becomes relative | P1.fix |
| 7 | nit | A symlinked settings file is replaced | P1.fix |

**Round 2** (b1c487e..44bf9b7). No blocking findings. All seven points of round 1 are closed.

| Kind | Finding | Result |
|---|---|---|
| plan | "Try again" without a restart could empty folder lists | Master plan P3.3 now says it restarts the app |
| nit 1 | A damaged folder list repaired while the app runs is overwritten | P1.fix2 |
| nit 2, 3 | Tests that miss write-order and stop-on-error mistakes | P1.fix2 |
| nit 4 | `realpath` runs on every save | P1.fix2 |
| nit 5 | Two spellings of a server folder count as two folders | Left open. Needs custom locations, which are out of scope |
| nit 6 | An unreadable folder list slows every settings read | P1.fix2 |

**After P1.fix2** (bc8e675). The lead read the source diff: no findings. Typecheck, build, 43 smoke E2E tests and the data-copy check pass.
