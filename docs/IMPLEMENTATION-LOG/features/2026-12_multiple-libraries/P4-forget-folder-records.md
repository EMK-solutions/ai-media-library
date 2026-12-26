# P4 — Forget a removed folder's records

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

Removing a folder from a library only takes it out of the folder list. Everything the app knows about its files stays in the database. This phase adds a choice to delete those records too. It is off by default, and then removing works as today.

What must not go wrong. A real database holds about 41,000 items and weeks of AI results:

1. Without the choice, nothing is deleted.
2. No file in the user's folders is written, moved or deleted, sidecars included.
3. Only records of files inside the removed folder go. Files that another folder of the library still covers keep theirs.
4. A crash at any moment leaves a consistent database, and repeating the removal finishes the work.
5. The window stays usable.

Rules: [CLAUDE.md](/CLAUDE.md) (sections 1a, 2 and 3), [desktop AGENTS.md](/apps/desktop-media/AGENTS.md), [product docs conventions](/docs/PRODUCT-FEATURES/CONVENTIONS.md). Paths are relative to `apps/desktop-media/` unless they start with `docs/`, `packages/` or `.cursor/`; `R/` means `src/renderer/`.

Facts:

- There is **no** remove-folder dialog. The entry **Remove (does not delete)** in the menu of a root (`R/components/sidebar-tree-folder-menu-pages.tsx`) calls `handleRemoveLibrary` in `R/hooks/use-folder-tree-handlers.ts`, which removes at once. A store subscriber then saves the folder list.
- Each library has its own database. `library_id` is always `DEFAULT_LIBRARY_ID` (`"local-default"`, `electron/db/folder-analysis-status.ts`).
- `foreign_keys` is on, but no table declares one. Nothing is deleted by itself.
- `runHardPurgeForMediaRows` in `electron/db/media-item-reconciliation.ts` is the existing deletion. It misses the search index `media_items_fts`, person suggestions, speech chunks, face tracks with their samples, and it leaves face groups with a wrong count or a missing picture.
- AI jobs, folder scans and the star rating write can insert a media item for a path that has none. So they must have ended before the deletion.
- "Check command" is the one in the Execution block. Known failures: two `native-face-real-image` tests, and `spawn-live-console` in Electron-as-Node only. Plain `pnpm test` skips database tests, so also run the named ones through Electron-as-Node as the Execution block says.

### Measured on a copy of a real database

2.4 GB, 41,208 items, 59,205 faces, 62,196 embeddings, 246,193 sync log rows. Electron as Node, better-sqlite3, WAL, on the developer's machine:

| Deleted | Way | Total | Main process blocked per batch: median / 95% | Largest WAL |
|---|---|---|---|---|
| 10,000 items | batches of 25 | 15.6 s | 42 / 70 ms | 8 MB |
| 10,000 items | batches of 50 | 14.9 s | 66 / 106 ms | 11 MB |
| 10,000 items | batches of 100 | 14.8 s | 131 / 181 ms | 12 MB |
| 10,000 items | one transaction | 6.3 s | 6,259 ms | 155 MB |
| 41,000 items | batches of 50 | 55.9 s | 70 / 97 ms, longest 163 ms | 11 MB |
| 41,000 items | one transaction | 23.2 s | 23,237 ms | 414 MB |

- The first batch took up to 1.8 s right after the file was copied, because nothing was cached yet.
- Preparing takes 0.4 to 0.9 s in all, in several short reads. Reading and matching all paths takes about 70 ms.
- `integrity_check` was `ok` after 10,000 and after 41,000 items, and so was the check of the search index.
- Recomputing all affected persons took about 20 ms.
- Deleting 10,000 items freed 129,000 of 585,545 pages (about 530 MB). `VACUUM` then took 14.5 s in one block and needs room for a second copy.
- **Query trap:** with 10 or more IDs, `library_id = ? AND id IN (...)` on `media_items` makes SQLite read the whole library, which cost 1 ms per item. `+library_id = ?` keeps it on the ID.

## Design

### Which paths belong to the folder: `electron/lib/folder-scope.ts`

```ts
export interface FolderScope {
  /** True for the folder itself and everything in it, unless a kept folder covers the path. */
  contains(targetPath: string): boolean;
}
export function createFolderScope(
  folderPath: string, keptFolders: readonly string[], realFolderPath?: string | null,
): FolderScope;
```

Paths are compared in JavaScript. There is no `LIKE`, so `%` and `_` in names mean nothing special.

- **Style of a path:** POSIX when it starts with exactly one `/`. Everything else is Windows, also `//server/share`. It does not depend on the machine, so tests with Windows paths pass on Linux.
- **Key of a Windows path:** `path.win32.normalize`, trailing `\` removed, `toLowerCase()`. **Key of a POSIX path:** `path.posix.normalize`, trailing `/` removed. Upper and lower case differ there, and a backslash is an ordinary character. An empty or blank path has no key and matches nothing.
- **Inside:** same style, and the keys are equal or the path key starts with the folder key plus the separator. So `D:\Doc` does not match `D:\Docs`. `D:\` has the key `d:` and `/` has the key `""`, and both work.
- **Kept folders protect more:** for them, POSIX keys are compared in lower case too, because a disk on macOS usually ignores case. Kept folders and the paths compared with them are also brought to one Unicode form (`normalize("NFC")`), because an accented letter can be stored in two ways. A mistake then keeps records and never deletes them.
- `contains` is true when the path is inside the removed folder and in no kept folder. If the removed folder is itself inside a kept folder, nothing matches.

**Kept folders** are the stored folders (`readStoredLibraryRoots(userDataPath)` in `electron/storage.ts`, which rejects when the list cannot be read) plus the folders the window sends, without the string that equals the removed folder exactly. A second spelling of the same folder (`d:\photos`) that stays in the list therefore protects everything. The stored list is not known when the read rejects, or when `isActiveLibraryRootsProtected()` or `wereActiveLibraryRootsDamaged()` is true after it. After a damaged list, the stored one holds only folders that were added again. Then the count is 0 and `forget` refuses.

**Two paths to the same files.** The scan knows a file by its volume and file ID, so a file has one item, under the path scanned last. A link, a mapped drive or a `subst` drive can therefore put the items of a kept folder under the path of the removed one. `electron/folder-records/read-folder-scope.ts` looks up the real paths of the removed folder and of all kept ones with `findRealPath` and their identities with `findFolderIds`, and `count` and `forget` both use it:

- The real paths of the kept folders are kept folders too.
- A path in the removed folder is also translated: the real path of the folder plus the rest of the path. It is out of scope when the path as stored **or** the translated one is in a kept folder.
- **Identity.** One network folder under two names (`\\NAS\photos` and `Z:` mapped by IP address) has two real paths. So the volume and file ID (`fs.stat` with `bigint`) of each folder and of all folders above it are compared too, in the pure `electron/lib/folder-identity.ts`. When the removed folder or one above it is a kept one, everything is protected. When a folder above a kept one is the removed one, the rest of the path is a kept folder under the removed spelling. An ID of 0 or a failed call is unknown and equals nothing. A wrong match only keeps more.
- The folders above are those of the real path, or of the path as given when there is none. They end at the drive or at `\\server\share`.
- Real paths and identities share the limit of `real-paths.ts`: at most 2 open calls, and each lookup gives up 2 seconds after its request. The identities of a folder are asked after its real path. So a drive that hangs costs 2 seconds, and the worst case is 4. When the real path of a folder hangs, its identities are not asked, so that the other folders keep a slot. There is no lookup when no other folder stays, or when the text already protects everything.
- **For a folder that does not answer, only the text counts**, so that a drive that is off does not block the removal of another folder. The last real path and identities found since the app started are used first. Otherwise a slow drive could let `forget` delete more than `count` said.
- The scan does not follow links inside a folder (`readdir` reports them as links and not as folders), so the translated path is right for everything a scan of the folder finds.

### What happens to each table

Read from all migrations in `electron/db/client.ts` and all of `electron/db`.

| Table or file | Decision |
|---|---|
| `media_items` | Deleted, also the ones marked as deleted. Kept whole when the item has another active row in `media_item_sources` with a path outside the scope |
| `media_items_fts` | Deleted by rowid. `media_item_id` has no index there, so the rowids are read once |
| `media_embeddings`, `media_speech_chunks` | Deleted |
| `media_face_instances`, `media_face_tracks`, `media_face_track_samples` | Deleted. Samples by `track_id`, before the tracks |
| `media_item_person_suggestions`, `media_item_tags` | Deleted |
| `media_item_sources` | Deleted by item, and by path in scope |
| `media_album_items` | Deleted. Gaps in `position` are allowed |
| `media_albums` | Kept, also when empty, because the user made them. `cover_media_item_id` becomes `NULL` when the cover goes, and the list then uses another photo |
| `fs_objects` | Deleted by path in scope, also the ones marked as deleted. A duplicate group with fewer than two files left is dissolved here and in `media_items.duplicate_group_id` |
| `folder_analysis_status`, `folder_quick_scan_snapshot` | Deleted by path in scope. Otherwise a later scan would skip the folders as unchanged |
| `folder_ai_summary_cache` | Deleted for the folder, its subfolders and its parents, with `invalidateFolderAiSummaryCache` |
| `face_clusters`, not merged | `member_count` counted again, a new representative when the old one goes, deleted when empty. `centroid_json` stays until the next **Find groups** |
| `face_clusters`, merged into a person | Kept. Never shown |
| `person_centroids` | Computed again for the affected persons. Deleted, with that person's suggestions, when no face is left. `similar_untagged_face_count` goes down by the deleted suggestions of that person, not below 0. The People list counts again on demand |
| `sync_operation_log` | Rows of deleted items with `sync_status = 'pending'` are deleted. The app never sends them, and they hold file paths |
| `media_tags`, `person_groups`, `person_tag_groups`, `media_album_person_tags`, `album_categories`, `media_album_categories` | Kept. The user made them, and they point to no file. A person without photos keeps the name |
| `sync_checkpoint`, `sync_conflicts`, `media_libraries`, `schema_migrations` | Kept. No link to an item or a folder |
| Face crop files | `<data folder>/face-crops/<face ID>.jpg` is deleted after the database. Only this path, **never** a path from `crop_path`. Current versions write no such files, old ones did |
| Memory | Search vector caches, and the "already done" file lists of photo analysis and face detection |
| Thumbnail, poster and TV caches | Kept. Shared, temporary and made from the files |

### Shared deletion: `electron/db/media-item-cascade.ts` and `media-item-cascade-faces.ts`

Used by the purge and by the new deletion, so there is one list of tables.

```ts
export interface MediaItemTarget { id: string; sourcePath: string }
export interface DependentRowIndex {
  ftsRowIds: Map<string, number[]>;
  /** Empty when the log is kept. */
  pendingLogRowIds: Map<string, number[]>;
}
export interface MediaItemCascadeResult {
  faceInstances: number; embeddings: number; albumItems: number; itemTags: number;
  sources: number; fsObjects: number; mediaItems: number;
  deletedFaceIds: string[];
  /** Persons of the deleted faces. */
  affectedTagIds: string[];
}
export function loadDependentRowIndex(
  db: SQLiteDatabase, libraryId: string, itemIds: ReadonlySet<string>, options: { includePendingLog: boolean },
): DependentRowIndex;
/** Deletes the items and everything that depends on them. Call it inside a transaction, with at most 400 items. */
export function deleteMediaItemsCascade(
  db: SQLiteDatabase, libraryId: string, targets: readonly MediaItemTarget[], index: DependentRowIndex,
): MediaItemCascadeResult;
```

Use the database type that `client.ts` already uses. The faces file exports the part for faces, tracks, suggestions and clusters. Order in one batch:

1. Read what is needed later: face IDs, their `tag_id` and `cluster_id`, suggestions per person, strong hashes of the `fs_objects` with a `duplicate_group_id`.
2. Lower `similar_untagged_face_count`. Delete samples, tracks, suggestions and faces.
3. For each cluster touched: count its faces. None: delete the cluster. Else set the count. If the representative is gone, take the face with the highest `confidence`, untagged ones first, then the smallest ID.
4. Delete the other dependent rows, and set album covers to `NULL`.
5. Delete the `fs_objects` by path, then for each strong hash call `refreshDuplicateGrouping` (exported from `electron/db/file-identity.ts`). When no `fs_objects` row has the group `dup:<hash>` any more, set `media_items.duplicate_group_id` to `NULL` for it.
6. Delete the search index and log rows with `WHERE rowid = ? AND media_item_id = ?` (log: `media_id`). The ID check matters, because SQLite can give a freed rowid to another item.
7. Delete the items last, with `+library_id = ?`. For `media_item_tags` and `media_item_sources` use only `media_item_id IN (...)`, for the same reason. The other tables have a fitting index on `(library_id, media_item_id)`.

### The deletion: `electron/db/forget-folder-records.ts`

```ts
/** What was deleted is given for every end, because finished transactions stay. */
export type ForgetFolderOutcome = { itemCount: number; deletedFaceIds: Set<string> } & (
  | { status: "done" | "work-not-stopped" | "incomplete" }
  | { status: "failed"; error: unknown }
);
/** Items that the deletion would remove. After a crash or an error, 0 means that nothing is left to do. */
export function countFolderRecords(scope: FolderScope): number;
export async function forgetFolderRecords(
  folderPath: string,
  scope: FolderScope,
  options: {
    /** Stops running work. False ends the deletion. */
    beforeRound: () => Promise<boolean>;
    onProgress: (progress: { deletedCount: number; totalCount: number }) => void;
  },
): Promise<ForgetFolderOutcome>;
```

The batches are in `electron/db/forget-folder-items.ts`, the parts without items in `forget-folder-leftovers.ts`. It never rejects.

It works in **small transactions of 50 items**. Each deletes some items together with everything that depends on them, then gives way with `setImmediate`. One transaction would be twice as fast but would block the app for 6 to 23 seconds.

One round:

1. `await beforeRound()`. From here to step 3 there is no `await`, so nothing can start in between.
2. In one transaction: delete the folder rows in scope and the summary cache. They go **first**, so a crash never leaves a folder marked as scanned without its items.
3. Read the items in scope. None left: see below.
4. Load the row index, then run the batches (`BEGIN IMMEDIATE`). Each batch first reads its items again by ID and leaves out those that are gone, no longer in scope, or have another source outside. It also deletes the `fs_objects` of further paths of its items in scope. Report the progress after each batch.
5. The **last batch is one item**. Before it come the lost paths and the persons (below). Its own transaction also computes the persons of that item again.

**A count of 0 means finished.** Without items the app removes a folder at once and offers no deletion, so nothing may be left to do after the commit that deletes the last item. That is why step 5 has this order. The last item is the one with the fewest named persons, so its transaction stays short. Other code can move or delete it meanwhile, so each batch looks for it before it commits, and holds back one of its own items when it is gone.

When a round finds no items, the parts without items run once more, for what other code wrote meanwhile. Then the next round starts, with `beforeRound` and the reading. Only when that finds no item either is the result `done`, without an `await` in between. An item that came back is deleted in another round. When items are found after the third deletion, the result is `incomplete`.

The parts without items:

1. Only after the items: load the row index again for the deleted IDs, and delete what was written meanwhile.
2. Lost paths: delete leftover `fs_objects` and `media_item_sources` with a path in scope, 400 per transaction, and give way in between. Skip the paths of items that are still there.
3. Persons: take the affected tags, plus every tag whose `sample_count` differs from its usable faces (`SQL_FI_EMBEDDING_USABLE` in `face-embeddings.ts`; export it). The second part finds what a crash left behind. For each, call `recomputeAndStoreCentroid` with the model and dimension from `getPersonCentroid`, and skip a tag without a centroid. If the centroid is gone afterwards, delete that person's suggestions. Give way after each person.

**No journal is needed after a crash.** The folder leaves the list only after a successful deletion. After a crash it is still there. With items left, removing it again finishes the work. With none left, everything was already done.

**File size:** the file does not shrink. SQLite uses the freed pages for new data. There is no `VACUUM`: it blocks for about 15 s and needs free space for a second copy of the database. Freed pages can still hold old data until they are used again. The docs say so.

### Running work, file writes and restarts: `electron/folder-records/forget-folder.ts`

```ts
export interface ForgetFolderDeps {
  readStoredRoots: () => Promise<string[]>;
  isRootsListProtected: () => boolean;
  findRealPath: (folder: string) => Promise<string | null>;
  findFolderIds: (folder: string, paths: readonly string[]) => Promise<Array<string | null>>;
  listRunningWork: () => RunningWorkItem[];
  stopRunningJobs: (timeoutMs: number) => Promise<boolean>;
}
export function countFolder(request: FolderRecordsRequest, deps: ForgetFolderDeps): Promise<CountFolderRecordsResult>;
export function forgetFolder(
  request: FolderRecordsRequest, options: { stopRunningWork: boolean }, deps: ForgetFolderDeps,
  onProgress: (progress: ForgetFolderRecordsProgress) => void,
): Promise<ForgetFolderRecordsResult>;
```

Both never reject. `forgetFolder`, in order:

1. A module flag refuses a second deletion (`already-running`). It is cleared on every path.
2. Build the scope. Refuse with `roots-not-saved` when the list is protected.
3. If `listRunningWork()` has items of kind `"job"` and `stopRunningWork` is not `true`: refuse with `running-work` and these items. A TV broadcast writes nothing, so it is neither listed nor stopped. All jobs count, not only those in this folder, because most jobs do not tell their folders.
4. `stopRunningJobs(30_000)`, also without listed work, because automatic scans are not listed. False: `work-not-stopped`.
5. `waitForUserFileWrites(30_000)`. False: `files-busy`.
6. `beginUserFileWrite()`, held until the end, so that a library switch waits for the deletion. `null`: `restarting`. Nothing was changed until here.
7. `forgetFolderRecords`, with `stopRunningJobs(30_000)` as `beforeRound`. This also stops a scan that starts by itself meanwhile.
8. Clear memory: `clearVectorCache`, `clearDescriptionVectorCache`, `clearSpeechVectorCache`, and the entries of `analyzedPhotosByFolder` and `detectedFacesByFolder` (`electron/ipc/state.ts`) whose folder is in scope. Also after a failure.
9. Delete the crop files of all deleted faces, also after a failure. A problem there is only logged.
10. Return the token in `finally`.

An unexpected error is logged and gives `failed`. When some records are already gone, the failure has `deletedCount` and another message.

**The face detection of one photo** (`detectFacesForMediaItem`) has no progress and was in no list, so it could save a face result, and with it the item, after the deletion. `runAsListedJob` in `electron/ipc/listed-job.ts` now puts it into `runningJobs`. So it is listed as **Detect faces**, stopping aborts it, and `stopRunningJobs` waits for its end. A library switch uses the same lists. A write token would fit less: it cannot be stopped, it would hold a switch for up to 90 s, and the message would speak of a file that is being written. A stopped detection answers with `stopped: true`, and the Face tags tab says **Face detection was stopped.**

New helpers:

- `electron/library-profiles/running-work.ts`: `export async function stopRunningJobs(timeoutMs: number): Promise<boolean>`, which is `stopAllJobs` with a deadline.
- `electron/lib/user-file-writes.ts`: `export function waitForUserFileWrites(timeoutMs: number): Promise<boolean>`. It waits like `closeUserFileWrites` but does not refuse new writes. `closeUserFileWrites` sets its flag and uses it.
- `electron/face-crop.ts`: `export async function deleteFaceCropFiles(faceIds: ReadonlySet<string>): Promise<void>`. It lists the crops folder once and deletes only `<id>.jpg` of these IDs. A missing folder is fine.

Messages:

| Reason | Message |
|---|---|
| `running-work` | Deleting stops the work that is running. |
| `already-running` | Records of a folder are already being deleted. |
| `roots-not-saved` | The folder list could not be read, so nothing was deleted. Restart the app and try again. |
| `work-not-stopped` | The running work did not stop. Try again in a moment. |
| `files-busy` | A photo or video file is still being written. Try again in a moment. |
| `restarting` | The app is restarting. |
| `incomplete` | Not everything was deleted. Try again. |
| `failed` | The records could not be deleted. Try again. |
| `work-not-stopped`, some deleted | The running work did not stop. Some records are already deleted. Remove again to finish. |
| `incomplete`, some deleted | Not everything was deleted. Remove again to finish. |
| `failed`, some deleted | An error stopped the deletion. Some records are already deleted. Remove again to finish. |

### IPC: `src/shared/folder-records-ipc.ts`

```ts
export const FOLDER_RECORDS_IPC_CHANNELS = {
  count: "folder-records:count",
  forget: "folder-records:forget",
  progress: "folder-records:progress",
} as const;
export interface FolderRecordsRequest {
  folderPath: string;
  /** Folders that stay in the library. Files in them keep their records. */
  keptFolders: string[];
}
export type CountFolderRecordsResult = { ok: true; itemCount: number } | { ok: false; message: string };
export type ForgetFolderRecordsFailureReason =
  | "already-running" | "roots-not-saved" | "work-not-stopped" | "files-busy" | "restarting" | "incomplete" | "failed";
export type ForgetFolderRecordsResult =
  | { ok: true; itemCount: number }
  | { ok: false; reason: "running-work"; message: string; runningWork: RunningWorkItem[] }
  /** `deletedCount` only when some records are already gone. */
  | { ok: false; reason: ForgetFolderRecordsFailureReason; message: string; deletedCount?: number };
export interface ForgetFolderRecordsProgress { deletedCount: number; totalCount: number }
export interface FolderRecordsDesktopApi {
  count: (request: FolderRecordsRequest) => Promise<CountFolderRecordsResult>;
  forget: (request: FolderRecordsRequest, options?: { stopRunningWork?: boolean }) => Promise<ForgetFolderRecordsResult>;
  onProgress: (listener: (progress: ForgetFolderRecordsProgress) => void) => () => void;
}
```

`DesktopApi` in `src/shared/ipc.ts` gets `folderRecords: FolderRecordsDesktopApi`.

### Renderer

State in `R/stores/remove-folder-slice.ts`, in the desktop store:

```ts
export interface RemoveFolderDialogState {
  folderPath: string;
  itemCount: number;
  /** Off when the dialog opens. */
  deleteRecords: boolean;
  /** Filled when the deletion was refused because of running work. */
  runningWork: RunningWorkItem[];
  busy: boolean;
  progress: ForgetFolderRecordsProgress | null;
  error: string | null;
}
export interface RemoveFolderSlice { removeFolderDialog: RemoveFolderDialogState | null }
```

`R/actions/remove-folder-actions.ts`, with `R/hooks/use-remove-folder-actions.ts` like `use-library-ui-actions.ts`:

```ts
export interface RemoveFolderActions {
  requestRemoveFolder: (folderPath: string) => Promise<void>;
  setDeleteRecords: (deleteRecords: boolean) => void;
  closeRemoveFolderDialog: () => void;
  confirmRemoveFolder: () => Promise<void>;
}
export function createRemoveFolderActions(deps: {
  store: DesktopStore; api: Pick<DesktopApi, "folderRecords">;
}): RemoveFolderActions;
```

- `requestRemoveFolder` asks for the count. More than 0: it opens the dialog. **0, or no count: it removes the folder at once, as today**; a failure is logged. It does nothing while a dialog is open or a count for this store runs (a `WeakSet`, as in `library-folder-actions.ts`).
- `setDeleteRecords` also clears `error` and `runningWork`. It and `closeRemoveFolderDialog` do nothing while `busy`.
- `confirmRemoveFolder` without the choice: removes the folder and closes. No call to the main process.
- With the choice: sets `busy`, listens to the progress and calls `forget`, with `stopRunningWork: true` only when `runningWork` is already on screen. Success: remove the folder, clear stale results, close. `running-work`: fill the list, end `busy`. Any other refusal, or no answer (`LIBRARY_TEXT.noAnswer`): show `error`, end `busy`, **and the folder stays**. With `deletedCount` it clears the AI search results and counts again before `busy` ends and shows the new number. It always stops listening.
- `addLibraryFolder` (`library-folder-actions.ts`) adds nothing while `busy`, because the deletion does not know the new folder. It does not ask for a folder then. When the deletion started while the user was choosing, the dialog **This folder cannot be added** says: "The records of another folder are being deleted. Add this folder afterwards." It lies above the busy dialog and has only a **Close** button.
- `keptFolders` is `libraryRoots` without the removed string, read at the time of each call.

`R/lib/remove-library-root.ts` exports `removeLibraryRootFromStore(store: DesktopStore, rootPath: string): void`: the body of today's `handleRemoveLibrary`, moved unchanged, and `clearForgottenFolderState(store: DesktopStore, folderPath: string): void`: deletes `folderStatusProgressByPath` entries inside the folder and resets the AI search results (`semanticResults`, `semanticStatus`, `semanticSearching`), because they can show deleted items.

### The dialog: `R/components/RemoveFolderDialog.tsx`

It uses `ConfirmActionDialog` and is mounted once in `App.tsx`, before `LibraryDialogs`, so that their messages lie above it. Few words, one checkbox. Texts in `UI_TEXT` (`R/lib/ui-text.ts`); numbers with `toLocaleString()`.

| Part | Text |
|---|---|
| Menu entry | **Remove from library** (was "Remove (does not delete)") |
| Title | Remove “{folder path}”? |
| Body | The files stay on your disk. |
| Checkbox, off | Also delete what the app knows about its {12,345} files ("its 1 file" for one) |
| Only when checked | AI results, face names, ratings and album entries are lost. This cannot be undone. |
| Checkbox when a stopped deletion left no file | Also delete what the app knows about its files |
| Running work | "This work is running and will be stopped:" and the list, as in `LibraryDialogBody.tsx` |
| Confirm | **Remove**; checked: **Remove and delete**; with running work: **Stop work and delete** |
| Busy | "Deleting {1,200} of {12,345}" and a `ProgressBar`; before the first progress "Stopping running work…". They replace the body |
| Error | `Notice tone="failed"` |

The icon is `FolderMinus` and the tone `default`. When checked, the tone is `destructive` with the default warning icon. Cancel has the first focus. While busy, both buttons are off, because half a deletion is of no use.

### Adding the folder again

Nothing is left that marks the folder as known. A later scan, in this or another library, creates new items as for a new folder. Albums and face names do not come back, except what is stored in the files themselves.

## Steps

### [x] P4.1 Which paths belong to a folder

- Files: `electron/lib/folder-scope.ts` (create): `FolderScope`, `createFolderScope`.
- Tests: `electron/lib/folder-scope.test.ts`, all with literal paths, so they are the same on Linux:
  - the folder itself, a file in it, a deep subfolder; `D:\Doc` against `D:\Docs\a.jpg`, `D:\Doc.jpg` and `D:\Doc 2`
  - Windows: other letter case, `/` instead of `\`, trailing `\`, `..` in the path; the drive root `D:\` against `D:\a.jpg` and `E:\a.jpg`
  - server paths: `\\server\share\photos` against another share and against `\\server\share\photos2`; `//server/share` is the same as `\\server\share`
  - POSIX: `/home/a` against `/home/a/x.jpg`, `/home/ab/x.jpg`, `/home/A/x.jpg` (outside); `/` holds every POSIX path and no Windows path; a name with a backslash
  - names with `%`, `_`, `[`, `'` and non-ASCII letters: `D:\a_b` does not match `D:\axb`
  - kept folder inside the removed one: its files are out, the others in; the same with other letter case on Windows and on POSIX
  - kept folder above the removed one, the same folder in another spelling, and a drive root as kept folder: nothing is in scope
  - a kept folder with an accented letter in the other Unicode form (NFC against NFD): its files are out
  - a kept folder with a similar prefix (`D:\Photos\A` kept, `D:\Photos\AB` in scope)
  - empty folder path and empty target: false
- Docs: none.
- Acceptance: the tests pass in plain Node. `pnpm typecheck` is green.
- Parallel: yes (with P4.2)

### [x] P4.2 One complete deletion for media items

- Files:
  - `electron/db/media-item-cascade.ts` and `electron/db/media-item-cascade-faces.ts` (create), as in the design. Keep each below 200 lines.
  - `electron/db/file-identity.ts` (change): export `refreshDuplicateGrouping`.
  - `electron/db/media-item-reconciliation.ts` (change): `runHardPurgeForMediaRows` uses the cascade with 400 items per call, still in one transaction, with `includePendingLog: false`. `PurgeResult` and both exported functions keep their shape. It does not compute persons again, as before.
- Tests: `electron/db/media-item-cascade.integration.test.ts`, with `describe.skipIf(!HAS_SQLITE)` and a temp database as in `media-albums.integration.test.ts`. Put the function that fills **every** table for an item into `electron/db/media-item-test-data.ts`; P4.3 uses it too.
  - after deleting one of two items, no table holds a row of the first and every row of the second is unchanged (compare all rows)
  - search index: a search finds the second item only; a rowid in the index that now belongs to another item is not deleted
  - cluster: count goes down; a deleted representative is replaced by the best untagged face; an empty cluster is gone; a merged one stays
  - `similar_untagged_face_count` goes down and never below 0
  - album: cover becomes `NULL`, the album and its order stay, also when it is empty
  - duplicates: three files with one hash, one deleted: the group stays; two deleted: it is dissolved in both tables
  - pending log rows go with `includePendingLog: true`; other states and other items stay; with `false` all stay
  - no targets: nothing changes. 400 targets work
  - **Schema guard:** read all tables of a new database. Every table must be in one of the lists "deleted", "updated" or "kept" in the test. The error says: decide in `media-item-cascade.ts` or `forget-folder-records.ts` what happens to it.
  - `media-albums.integration.test.ts` stays green; add a case that the purge empties the search index and the speech chunks
- Docs: none.
- Acceptance: the tests pass in Electron-as-Node. `EXPLAIN QUERY PLAN` of the final delete on `media_items` with 50 IDs uses the ID index (part of the test).
- Parallel: yes (with P4.1)

### [x] P4.3 Count and delete the records of a folder

- Files:
  - `electron/db/forget-folder-records.ts` (create): `countFolderRecords`, `forgetFolderRecords`. If it grows past 200 lines, move the end part to `electron/db/forget-folder-leftovers.ts`.
  - `electron/db/face-embeddings.ts` (change): export `SQL_FI_EMBEDDING_USABLE`.
- Tests: `electron/db/forget-folder-records.integration.test.ts`:
  - folders `D:\Doc` and `D:\Docs`: only the first goes, and the count matches
  - a folder with `%` and `_` in its name; a server path; a POSIX path
  - a kept folder inside the removed one: its items, folder rows, albums and faces stay
  - a removed folder inside a kept one: count 0, nothing changes, `done` with `itemCount` 0
  - items marked as deleted go too; an item with an active source outside the scope stays whole, with its `fs_objects`
  - leftovers without an item go: `fs_objects`, sources, folder rows, snapshots, the summary cache of a parent
  - persons: a person with faces inside and outside gets a new centroid; a person with faces only inside loses the centroid and all suggestions, and keeps the name; an untouched person keeps the same row
  - 120 items: three batches, progress ends at 120 of 120, and other code ran between the batches (`setImmediate` counter)
  - **crash:** `beforeRound` answers true, then an error is thrown from `onProgress` after the first batch. The database is consistent (no dependent row without its item), folder rows are gone, and a second run ends with `done` and correct persons
  - `beforeRound` answers false: `work-not-stopped`, nothing changed
  - an item added between the batches goes in the next round; one that is added in every round gives `incomplete`
  - **files:** a real temp folder with a photo, a video, an `.xmp` and a `.json` file: names, bytes and times are the same afterwards
  - new items inserted afterwards for the same paths are counted again and have no old faces, albums or search rows
- Docs: none.
- Acceptance: the tests pass in Electron-as-Node. Then once on a copy of the real database in a new temp folder, with a script that is not committed: the counts per table before and after fit the design, `integrity_check` is `ok`, the times are near the table above, and the copy is deleted. Do not write names or paths from it into the commit, the plan or the report.
- Parallel: no

### [x] P4.4 Stop work, delete, report progress

- Files:
  - `src/shared/folder-records-ipc.ts` (create): the contract. `src/shared/ipc.ts` (change): `folderRecords` in `DesktopApi`.
  - `electron/folder-records/forget-folder.ts` (create): `countFolder`, `forgetFolder`, the messages.
  - `electron/ipc/folder-records-handlers.ts` (create): `registerFolderRecordsHandlers(): void`. It checks the types of the arguments: a wrong one gives `failed` or a failed count, and only the value `true` stops work. Progress goes to `event.sender`, unless it is destroyed. `electron/startup/register-ipc-handlers.ts` (change): register it.
  - `electron/preload.ts` (change): `folderRecords`; `onProgress` returns a function that stops listening.
  - `electron/library-profiles/running-work.ts`, `electron/lib/user-file-writes.ts`, `electron/face-crop.ts` (change): the three helpers.
- Tests:
  - `electron/folder-records/forget-folder.test.ts` (database module mocked): every reason with its message; nothing is deleted for any refusal; jobs are stopped although none is listed; a TV broadcast alone does not refuse and is not stopped; order is stop, wait for writes, token, delete; the token is returned after success, refusal and error, so that `closeUserFileWrites` answers true; it waits while the deletion runs; two calls at once: the second gets `already-running`, and a later one works; kept folders are the stored and the sent ones without the exact string; protected list: count 0 and `roots-not-saved`; the lists in memory lose only folders in scope
  - `running-work.test.ts`: `stopRunningJobs` stops jobs and not the broadcast; false on timeout
  - `user-file-writes.test.ts`: waiting does not refuse new writes; true at once without writes; false on timeout
  - `electron/face-crop.test.ts` (exists): deletes only the given IDs, ignores a missing folder, and an ID such as `..\..\x` deletes nothing
  - `electron/ipc/folder-records-handlers.test.ts`: wrong arguments; `stopRunningWork: "yes"` does not stop work; a destroyed window gets no progress
- Docs: none.
- Acceptance: Check command green. By hand in the app's developer tools with a temp library: `window.desktopApi.folderRecords.count(...)` answers the number of scanned files.
- Parallel: no

### [x] P4.5 Remove-folder state and actions

- Files:
  - `R/stores/remove-folder-slice.ts` (create); `R/stores/desktop-store.tsx` (change): add the slice.
  - `R/lib/remove-library-root.ts` (create): the two functions. `R/hooks/use-folder-tree-handlers.ts` (change): `handleRemoveLibrary` calls `removeLibraryRootFromStore`. **The behaviour does not change in this step.**
  - `R/actions/remove-folder-actions.ts`, `R/hooks/use-remove-folder-actions.ts` (create).
- Tests:
  - `R/lib/remove-library-root.test.ts`: selection inside and outside the folder; expanded folders, child lists and analysis of a similar prefix stay; the forgotten state is cleared only for the folder
  - `R/actions/remove-folder-actions.test.ts`: count above 0 opens with the choice off; 0, a failed and a rejected count remove at once; a second request while counting does nothing; confirm without the choice never calls `forget`; with it, the folder leaves the list only after `ok: true`; `running-work` fills the list, and the second confirm sends `stopRunningWork: true`; switching the choice off clears list and error; failure and rejection keep the folder and show the text; nothing works while busy; progress is shown and listening ends on every path; `keptFolders` is right
- Docs: none.
- Acceptance: Check command green; removing a folder in the app works as before.
- Parallel: no

### [x] P4.6 The dialog. **Look at the pictures before the commit**

- Files:
  - `R/components/RemoveFolderDialog.tsx` (create): `RemoveFolderDialog(): ReactElement`. If the running work list can be shared, move it from `LibraryDialogBody.tsx` to `R/components/RunningWorkList.tsx` and use it in both.
  - `R/App.tsx` (change): mount it. `R/hooks/use-folder-tree-handlers.ts` (change): `handleRemoveLibrary` calls `requestRemoveFolder`.
  - `R/components/sidebar-tree-folder-menu-pages.tsx`, `R/lib/ui-text.ts` (change): the menu text and the dialog texts.
  - `tests/visual/capture-remove-folder.spec.ts` (create): pictures as in `capture-libraries.spec.ts`, in both sizes: unchecked; checked; a very long folder path; running work (replace the IPC handler, with 8 jobs); busy with progress; error.
  - `tests/e2e/folder-browsing.spec.ts` (change): the existing remove test uses the new menu text and confirms the dialog.
- Tests: `R/components/RemoveFolderDialog.test.tsx`: checkbox off at first, with its number; "1 file"; the warning only when checked; button texts and tone in each state; busy hides the checkbox and disables both buttons; progress bar with a name; the error is read out; the checkbox works with the keyboard, and the label belongs to it. `SidebarTreeFolderMenu.test.tsx`: the new text, on roots only.
- Docs: none.
- Acceptance: Check command green. Run the pictures after `pnpm build` with `EMK_VISUAL_OUT_DIR=<temp folder> pnpm exec playwright test --config playwright.visual.config.ts tests/visual/capture-remove-folder.spec.ts`. Look at each: nothing cut off, few words, the checkbox line reads as one sentence, the red button only when checked. Give the folder to the lead. By hand, with `EMK_DESKTOP_USER_DATA_PATH` and `EMK_DESKTOP_RUNTIME_ROOT_PATH` on new temp folders and a temp folder of photos: remove without the choice, add again, remove with it while a scan runs, then add again; open Albums and People afterwards.
- Parallel: no

### [x] P4.7 E2E and docs

- Files: `tests/e2e/folder-browsing.spec.ts` (change). It is already in the smoke run. Wait for a scan with `expect.poll` on `window.desktopApi.folderRecords.count`.
- Tests:
  - remove without the choice: the row is gone, the count is unchanged, the files are on disk
  - remove with the choice: two roots `photos` and `photos-2`; after removing the first its count is 0, the count of the second is unchanged, all files have the same bytes; then add the first again: its count comes back
  - Cancel changes nothing
- Docs:
  - `docs/PRODUCT-FEATURES/01-library-browsing-and-media-viewer/01-library-roots-and-folder-tree.md`: sub-feature for removing, J-01-01-4, the menu row and the dialog in section 6, BR-6, BR-7 and new rules (off by default; files covered by another folder keep their records; running work is stopped after asking; the folder stays when deleting fails), section 9, the channels in section 11, section 12, and section 13: replace the open question by the limits (the file does not shrink; no undo; no cancel). Set `last_reviewed`.
  - `docs/PRODUCT-FEATURES/11-settings-and-configuration/05-libraries.md`: the limitation about removed folders now says that records stay unless the user chooses to delete them.
  - `docs/PRODUCT-FEATURES/11-settings-and-configuration/04-app-data-locations.md`: the database file keeps its size, the space is used again, and old data can remain readable in the file until then.
  - `docs/PRODUCT-FEATURES/02-catalog-and-metadata/02-file-identity-and-change-tracking.md`: the purge now also removes search index, speech, suggestions and tracks. The README of `01-folder-scan-and-catalog`: a link to the removal.
  - `docs/PRODUCT-FEATURES/04-people-and-faces/01-face-detection.md`, end of section 9: it says that removing a library root removes the faces. Correct it: only with the choice.
  - `docs/END-USER-GUIDE/overview.md`, "Separate libraries": the line about removing a folder, with the choice in plain words.
  - `apps/desktop-media/AGENTS.md` and `.cursor/rules/desktop-media.mdc`, SQLite section, same text: a new table that depends on a media item goes into `electron/db/media-item-cascade.ts`, one that depends on a folder path into `forget-folder-records.ts`; delete media items only through them; long deletions run in small transactions.
- Acceptance: Check command green, with both smoke shards. No other doc still says "Remove (does not delete)" (search `docs/PRODUCT-FEATURES` and `docs/END-USER-GUIDE`).
- Parallel: no

## Risks and edge cases

- **Wrong scope is the worst error.** It is decided in one pure function, checked again in each batch, and every doubt keeps records.
- **Work that starts during the deletion.** The dialog blocks the window, each round stops jobs again, and so does the last look for items at the very end.
- **A folder behind a link or a mapped drive that does not answer**, because the drive is off or slow. Only the text is compared. When such a kept folder and the removed one lead to the same files, their records are deleted. This needs both folders in one library and a drive that has not answered since the app started. There are two slots for lookups, so two folders that hang also leave the other folders unknown.
- **Shares inside each other.** Nothing above `\\server\share` can be seen. When one library folder is reached through a share and another through a second share that contains or lies inside the first, only the folders below both can be recognized. Example: with `\\NAS\photos` and `\\NAS\all\photos` everything is protected, but with `\\NAS\photos` and `\\NAS\all` it is not.
- **Hard links.** One file with two names in two folders has one item, under the path scanned last, and comparing folders does not show that. When that folder is removed with the choice, the records are deleted although the file is still in the other folder. Accepted, because hard links between photo folders are rare.
- **Links inside a removed folder.** No scan follows them. Items under such a link exist only when the link was a folder of the library itself and was removed without the choice. They are deleted with the folder around it, also when their real path is in a kept folder. A lookup for every subfolder would be needed to protect them.
- **Slow disks.** Batches can take longer than measured. The main process still answers between them. 41,000 items take about a minute, more on a hard disk. The bar shows it.
- **Quitting or a crash during the deletion.** Finished batches stay deleted, and the folder is still in the list. Once no item is left, the work is finished. Crop files of finished batches can remain; nothing uses them.
- **Two app windows on one library.** Another process can write to the database. `BEGIN IMMEDIATE` waits for its lock like all other writes; a timeout gives `failed`, and the folder stays. Its jobs are not stopped.
- **A disconnected drive.** The deletion needs no access to the folder, so it also works then. The dialog is the same.
- **A library switch during the deletion** waits up to 90 s for the token, then says that a file is still being written. The dialog blocks the switcher, so only automation can reach this.
- **Older leftovers.** Search index rows and face tracks that the old purge left without an item have no path, so they cannot be assigned to a folder. They stay. No search shows them. In the measured database these were about 26,400 search index rows and 27,300 log rows, so old titles and paths stay readable in the file. The docs of P4.7 say so.
- **Persons outside the folder.** A person whose stored number of faces was already wrong is computed again too. That corrects the person, and it is how a second run finds the persons a crash left behind.
- **Rows written late, then a crash.** Rows that other code writes for a deleted item, or for a path in the folder, are lost track of when the app crashes before the last part. Nothing shows them. Running work is stopped first, so this needs two rare events.
- **Remaining suggestions** of a person whose centroid changed were made with the old one. The next face run renews them.

## Deviations from the master plan

1. **Small transactions instead of one.** Measured: one transaction blocks the app for 6 s with 10,000 items and 23 s with 41,000. With batches, each blocks for about 70 ms. Each batch is complete in itself, the folder leaves the list last, and a repeat finishes the work, so a crash is still safe.
2. **The dialog is new.** The plan speaks of a checkbox in the remove-folder dialog, but the app removes at once today. When the app has records, there is now one more click. Without records, it still removes at once.
3. **The menu text changes** from "Remove (does not delete)" to "Remove from library", because the old one contradicts the new choice.
4. **The purge changes too.** It now uses the same complete deletion. Otherwise two lists of tables would drift apart, and the old one already misses five tables.
5. **Running work must stop first**, after asking. The plan does not mention it. Without it, a job would put records back.
6. **Real paths decide too.** The plan speaks only of the folder and of folders that still cover a file. Two folders of one library can lead to the same files through a link or a mapped drive, so these are recognized, except when the drive is off or for the cases under Risks.
7. **The face detection of one photo is now running work**, so a library switch lists it and asks as well.
8. **Seven steps instead of three.** P4.1 to P4.4 are the plan's P4.1, P4.5 and P4.6 its P4.2, P4.7 its P4.3.

## Review

**P4.3 on a copy of the real database, 2026-12-26.** 7,005 items in 13.4 s, then the largest root with 33,998 items in 47.2 s. Blocked per batch: median 71 to 81 ms, longest 165 ms. Longest block of a run: 257 ms, and 674 ms once for the first batch on a cold disk. `integrity_check` and the search index check were `ok`, and the rows of all other files were unchanged. The crash test throws after every single commit; a second run always gave the same content as an uninterrupted one.

**Round 1, 2026-12-26, range 8c28bfc..373f17f.** Two blocking findings, five nits. All go to `P4.fix`.

- Blocking B1: kept folders are compared as text only. A second folder that is a link or a mapped drive to the same files takes over their items at a scan, and removing it with the choice deleted the records of files that the other folder still covers. Confirmed with a junction.
- Blocking B2: a crash or error in the end part leaves no item, so the next removal counts 0 and never finishes the persons and lost paths.
- N1: work that starts during the end part survives `done`.
- N2: the face detection of a single photo is not known as running work and can put an item back.
- N3: a folder can be added while a deletion runs, and is then not protected.
- N4: after a partial deletion the texts say that nothing was deleted, and face pictures of finished batches stay.
- N5: the design names `readSettings`, the code uses `readStoredLibraryRoots`. `source_of_truth` of the folder tree doc has six paths instead of at most five.

Fixed in f9929e6. Run on a fresh copy of the real database with the new order: the largest root, 41,003 items, in 58.1 s, longest block 314 ms, `integrity_check` ok, all other items unchanged, count 0 afterwards.

**Round 2, 2026-12-26, range 373f17f..f9929e6.** One blocking finding, one plan finding, five nits. B1 is closed for junctions, link chains and `subst`, B2 for every normal run.

- Blocking: one network folder under two names (`\\NAS\photos` and `Z:` mapped by IP address) has two different real paths, so the records of the kept folder were deleted. Confirmed with `\\localhost` and `\\127.0.0.1`. To `P4.fix2`: compare folder identity as well.
- Plan: hard links. One file with two names in two folders has one item, and no comparison of folders sees that. Accepted by the lead under auto-approved mode, as the reviewer recommends, and added to Risks and the product doc.
- Nits, to `P4.fix2`: the reserved last item can change meanwhile; the message about adding a folder lies behind the busy dialog; stale search results after a partial deletion; a rotated temp picture stays after a stop; raw error text in the Face tags tab.

All fixed in `P4.fix2`. One gap stays, accepted by the lead under auto-approved mode: when one network share contains another (`\\NAS\all` and `\\NAS\photos`) and both are in the library, nothing above a share root can be compared. Risks and the product doc say so.

**Round 3, 2026-12-26, P4.fix2 (8a8ee9a).** No blocking findings, three nits, all fixed in `P4.fix3` by the lead: a drive that is off took both lookup slots from the third folder on; the remove question could open below a library dialog; the face pipeline left a temp picture for each rotated photo without faces (older).
