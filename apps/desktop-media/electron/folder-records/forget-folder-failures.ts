import type {
  CountFolderRecordsResult,
  ForgetFolderRecordsFailureReason,
  ForgetFolderRecordsResult,
} from "../../src/shared/folder-records-ipc";

export const FORGET_FOLDER_MESSAGES: Record<ForgetFolderRecordsFailureReason | "running-work", string> = {
  "running-work": "Deleting stops the work that is running.",
  "already-running": "Records of a folder are already being deleted.",
  "roots-not-saved":
    "The folder list could not be read, so nothing was deleted. Restart the app and try again.",
  "work-not-stopped": "The running work did not stop. Try again in a moment.",
  "files-busy": "A photo or video file is still being written. Try again in a moment.",
  restarting: "The app is restarting.",
  incomplete: "Not everything was deleted. Try again.",
  failed: "The records could not be deleted. Try again.",
};

/** The reasons that can come after some records are gone. */
const PARTIAL_MESSAGES = {
  "work-not-stopped": "The running work did not stop. Some records are already deleted. Remove again to finish.",
  incomplete: "Not everything was deleted. Remove again to finish.",
  failed: "An error stopped the deletion. Some records are already deleted. Remove again to finish.",
};

export function countFailure(): CountFolderRecordsResult {
  return { ok: false, message: "The records could not be counted." };
}

export function forgetFailure(reason: ForgetFolderRecordsFailureReason): ForgetFolderRecordsResult {
  return { ok: false, reason, message: FORGET_FOLDER_MESSAGES[reason] };
}

export function partialFailure(
  reason: keyof typeof PARTIAL_MESSAGES,
  deletedCount: number,
): ForgetFolderRecordsResult {
  return { ok: false, reason, message: PARTIAL_MESSAGES[reason], deletedCount };
}
