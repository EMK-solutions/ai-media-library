import type {
  LibraryProfileFailure,
  LibraryProfileFailureReason,
} from "../../src/shared/library-profile-ipc";
import {
  MAX_LIBRARY_NAME_LENGTH,
  MAX_LIBRARY_PROFILES,
  type LibraryNameProblem,
} from "../../src/shared/library-profiles";
import { LibraryRegistryError } from "./registry-read";

const NAME_PROBLEM_MESSAGES: Record<LibraryNameProblem, string> = {
  empty: "Enter a name.",
  "too-long": `Use at most ${MAX_LIBRARY_NAME_LENGTH} characters.`,
  duplicate: "Another library already has this name.",
};

/** Thrown inside a list update to abort it. Nothing is written then. */
export class LibraryOperationError extends Error {
  constructor(readonly failure: LibraryProfileFailure) {
    super(failure.message);
    this.name = "LibraryOperationError";
  }
}

export function libraryFailure(
  reason: LibraryProfileFailureReason,
  message: string,
  nameProblem?: LibraryNameProblem,
): LibraryProfileFailure {
  return { ok: false, reason, message, ...(nameProblem === undefined ? {} : { nameProblem }) };
}

export function unknownLibraryFailure(): LibraryProfileFailure {
  return libraryFailure("unknown-library", "This library is no longer in the list.");
}

export function invalidNameFailure(problem: LibraryNameProblem): LibraryProfileFailure {
  return libraryFailure("invalid-name", NAME_PROBLEM_MESSAGES[problem], problem);
}

export function limitReachedFailure(): LibraryProfileFailure {
  return libraryFailure(
    "limit-reached",
    `You can have at most ${MAX_LIBRARY_PROFILES} libraries. Remove one first.`,
  );
}

export function defaultLibraryFailure(): LibraryProfileFailure {
  return libraryFailure("default-library", "The default library cannot be removed.");
}

export function libraryInUseFailure(use: "open" | "next"): LibraryProfileFailure {
  const problem = use === "open" ? "This library is open." : "This library opens at the next start.";
  return libraryFailure("library-in-use", `${problem} Open another library first.`);
}

export function toLibraryFailure(error: unknown): LibraryProfileFailure {
  if (error instanceof LibraryOperationError) {
    return error.failure;
  }
  if (error instanceof LibraryRegistryError) {
    return libraryFailure("list-unavailable", error.message);
  }
  console.error("[libraries] The list of libraries could not be changed:", error);
  const detail = error instanceof Error ? error.message : String(error);
  return libraryFailure("save-failed", `The change could not be saved: ${detail}`);
}
