/** Types and pure rules for the list of libraries. "Library roots" are folders inside one library. */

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
export type LibraryNameValidation =
  | { ok: true; name: string }
  | { ok: false; problem: LibraryNameProblem };

function normalizeLibraryName(name: string): string {
  return name.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** Returns the normalized name to store. Pass `exceptId` when renaming that library. */
export function validateLibraryName(
  name: string,
  libraries: readonly LibraryProfile[],
  exceptId?: string,
): LibraryNameValidation {
  const normalized = normalizeLibraryName(name);
  if (normalized.length === 0) {
    return { ok: false, problem: "empty" };
  }
  if (normalized.length > MAX_LIBRARY_NAME_LENGTH) {
    return { ok: false, problem: "too-long" };
  }
  const key = normalized.toLowerCase();
  const isDuplicate = libraries.some(
    (library) =>
      library.removedAt === null &&
      library.id !== exceptId &&
      normalizeLibraryName(library.name).toLowerCase() === key,
  );
  return isDuplicate ? { ok: false, problem: "duplicate" } : { ok: true, name: normalized };
}

/** Removed libraries do not count towards the limit. The default library does. */
export function canAddLibrary(libraries: readonly LibraryProfile[]): boolean {
  return libraries.filter((library) => library.removedAt === null).length < MAX_LIBRARY_PROFILES;
}
