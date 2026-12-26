import type {
  CountFolderRecordsResult,
  FolderRecordsRequest,
  ForgetFolderRecordsProgress,
  ForgetFolderRecordsResult,
} from "../../src/shared/folder-records-ipc";
import type { RunningWorkItem } from "../../src/shared/library-profile-ipc";
import { countFolderRecords, forgetFolderRecords } from "../db/forget-folder-records";
import { deleteFaceCropFiles } from "../face-crop";
import { createFolderScope, type FolderScope } from "../lib/folder-scope";
import { beginUserFileWrite, waitForUserFileWrites } from "../lib/user-file-writes";
import { countFailure, forgetFailure, FORGET_FOLDER_MESSAGES } from "./forget-folder-failures";
import { clearFolderMemory } from "./forget-folder-memory";

const STOP_JOBS_TIMEOUT_MS = 30_000;
const FILE_WRITES_TIMEOUT_MS = 30_000;

export interface ForgetFolderDeps {
  /** Rejects when the list cannot be read. */
  readStoredRoots: () => Promise<string[]>;
  /** True when the stored list is not known. Asked after the read, because the read finds it out. */
  isRootsListProtected: () => boolean;
  listRunningWork: () => RunningWorkItem[];
  stopRunningJobs: (timeoutMs: number) => Promise<boolean>;
}

let isForgetting = false;

/** null when the other folders of the library are not known: then nobody can say which files they cover. */
async function readScope(request: FolderRecordsRequest, deps: ForgetFolderDeps): Promise<FolderScope | null> {
  let storedRoots: string[];
  try {
    storedRoots = await deps.readStoredRoots();
  } catch (error) {
    console.error("[folder-records] The folder list could not be read:", error);
    return null;
  }
  if (deps.isRootsListProtected()) {
    return null;
  }
  // Another spelling of the removed folder stays in, and then protects all of it.
  const keptFolders = [...storedRoots, ...request.keptFolders].filter((folder) => folder !== request.folderPath);
  return createFolderScope(request.folderPath, keptFolders);
}

/** Never rejects. */
export async function countFolder(
  request: FolderRecordsRequest,
  deps: ForgetFolderDeps,
): Promise<CountFolderRecordsResult> {
  try {
    const scope = await readScope(request, deps);
    return { ok: true, itemCount: scope === null ? 0 : countFolderRecords(scope) };
  } catch (error) {
    console.error("[folder-records] The records could not be counted:", error);
    return countFailure();
  }
}

async function deleteRecords(
  folderPath: string,
  scope: FolderScope,
  deps: ForgetFolderDeps,
  onProgress: (progress: ForgetFolderRecordsProgress) => void,
): Promise<ForgetFolderRecordsResult> {
  let outcome: Awaited<ReturnType<typeof forgetFolderRecords>>;
  try {
    outcome = await forgetFolderRecords(folderPath, scope, {
      beforeRound: () => deps.stopRunningJobs(STOP_JOBS_TIMEOUT_MS),
      onProgress,
    });
  } finally {
    // Also after a failure, because some records can be gone.
    clearFolderMemory(scope);
  }
  if (outcome.status !== "done") {
    return forgetFailure(outcome.status);
  }
  try {
    await deleteFaceCropFiles(outcome.deletedFaceIds);
  } catch (error) {
    // Nothing uses the files any more.
    console.error("[folder-records] Some face pictures could not be deleted:", error);
  }
  return { ok: true, itemCount: outcome.itemCount };
}

async function stopWorkAndDelete(
  request: FolderRecordsRequest,
  options: { stopRunningWork: boolean },
  deps: ForgetFolderDeps,
  onProgress: (progress: ForgetFolderRecordsProgress) => void,
): Promise<ForgetFolderRecordsResult> {
  const scope = await readScope(request, deps);
  if (scope === null) {
    return forgetFailure("roots-not-saved");
  }
  // A TV broadcast writes nothing, so it goes on.
  const runningWork = deps.listRunningWork().filter((item) => item.kind === "job");
  if (runningWork.length > 0 && options.stopRunningWork !== true) {
    return { ok: false, reason: "running-work", message: FORGET_FOLDER_MESSAGES["running-work"], runningWork };
  }
  // Also without listed work, because automatic scans are not listed.
  if (!(await deps.stopRunningJobs(STOP_JOBS_TIMEOUT_MS))) {
    return forgetFailure("work-not-stopped");
  }
  if (!(await waitForUserFileWrites(FILE_WRITES_TIMEOUT_MS))) {
    return forgetFailure("files-busy");
  }
  // Nothing is written to a file here. The token makes a library switch wait for the deletion.
  const endFileWrite = beginUserFileWrite();
  if (endFileWrite === null) {
    return forgetFailure("restarting");
  }
  try {
    return await deleteRecords(request.folderPath, scope, deps, onProgress);
  } finally {
    endFileWrite();
  }
}

/** Deletes the records of a folder, never one of its files. Never rejects. A refusal deletes nothing. */
export async function forgetFolder(
  request: FolderRecordsRequest,
  options: { stopRunningWork: boolean },
  deps: ForgetFolderDeps,
  onProgress: (progress: ForgetFolderRecordsProgress) => void,
): Promise<ForgetFolderRecordsResult> {
  if (isForgetting) {
    return forgetFailure("already-running");
  }
  isForgetting = true;
  try {
    return await stopWorkAndDelete(request, options, deps, onProgress);
  } catch (error) {
    console.error("[folder-records] The records could not be deleted:", error);
    return forgetFailure("failed");
  } finally {
    isForgetting = false;
  }
}
