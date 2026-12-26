import { randomUUID } from "node:crypto";
import type {
  LibraryProfileListResult,
  LibraryProfileResult,
  LibraryProfileSummary,
} from "../../src/shared/library-profile-ipc";
import {
  canAddLibrary,
  DEFAULT_LIBRARY_PROFILE_ID,
  type LibraryProfile,
} from "../../src/shared/library-profiles";
import { getActiveLibrary } from "./active-library";
import {
  defaultLibraryFailure,
  libraryFailure,
  libraryInUseFailure,
  LibraryOperationError,
  toLibraryFailure,
  unknownLibraryFailure,
} from "./library-failures";
import { LIBRARIES_FOLDER_NAME, resolveLibraryDataDir } from "./library-files";
import { loadLibraryRegistry, updateLibraryRegistry } from "./registry";
import type { LibraryRegistry } from "./registry-format";
import { findLibrary, replaceLibrary, requireRoomForLibrary, requireValidName } from "./registry-rules";

/** The library of this run. `null` when it could not be determined. */
export function getOpenLibraryId(): string | null {
  const active = getActiveLibrary();
  if (active === null) {
    return DEFAULT_LIBRARY_PROFILE_ID;
  }
  return active.status === "resolved" ? active.profile.id : null;
}

function toSummary(userDataPath: string, library: LibraryProfile): LibraryProfileSummary {
  return {
    id: library.id,
    name: library.name,
    folderPath: resolveLibraryDataDir(userDataPath, library.dataDir),
    createdAt: library.createdAt,
    removedAt: library.removedAt,
    isDefault: library.id === DEFAULT_LIBRARY_PROFILE_ID,
    isOpen: library.id === getOpenLibraryId(),
  };
}

/** `change` sees the list just read, and throws `LibraryOperationError` to refuse. */
async function changeLibrary(
  userDataPath: string,
  libraryId: string,
  change: (registry: LibraryRegistry) => LibraryRegistry,
): Promise<LibraryProfileResult> {
  try {
    const registry = await updateLibraryRegistry(userDataPath, change);
    return { ok: true, library: toSummary(userDataPath, findLibrary(registry, libraryId)) };
  } catch (error) {
    return toLibraryFailure(error);
  }
}

/** Includes removed libraries. Without a list file, shows what the first change would store. */
export function listLibraries(userDataPath: string): LibraryProfileListResult {
  try {
    const { libraries } = loadLibraryRegistry(userDataPath);
    return {
      ok: true,
      libraries: libraries.map((library) => toSummary(userDataPath, library)),
      canAddLibrary: canAddLibrary(libraries),
    };
  } catch (error) {
    console.error("[libraries] The libraries could not be listed:", error);
    return libraryFailure("list-unavailable", error instanceof Error ? error.message : String(error));
  }
}

/** Only adds an entry. The first start of the library creates its folder and database. */
export async function createLibrary(userDataPath: string, name: string): Promise<LibraryProfileResult> {
  const id = randomUUID();
  return changeLibrary(userDataPath, id, (registry) => {
    const library: LibraryProfile = {
      id,
      name: requireValidName(name, registry),
      dataDir: `${LIBRARIES_FOLDER_NAME}/${id}`,
      createdAt: new Date().toISOString(),
      initializedAt: null,
      removedAt: null,
    };
    requireRoomForLibrary(registry);
    return { ...registry, libraries: [...registry.libraries, library] };
  });
}

export async function renameLibrary(
  userDataPath: string,
  libraryId: string,
  name: string,
): Promise<LibraryProfileResult> {
  return changeLibrary(userDataPath, libraryId, (registry) => {
    const library = findLibrary(registry, libraryId);
    if (library.removedAt !== null) {
      throw new LibraryOperationError(unknownLibraryFailure());
    }
    return replaceLibrary(registry, { ...library, name: requireValidName(name, registry, libraryId) });
  });
}

/** Hides the library and keeps its files. */
export async function removeLibrary(userDataPath: string, libraryId: string): Promise<LibraryProfileResult> {
  return changeLibrary(userDataPath, libraryId, (registry) => {
    const library = findLibrary(registry, libraryId);
    if (library.id === DEFAULT_LIBRARY_PROFILE_ID) {
      throw new LibraryOperationError(defaultLibraryFailure());
    }
    if (library.removedAt !== null) {
      return registry;
    }
    if (library.id === getOpenLibraryId()) {
      throw new LibraryOperationError(libraryInUseFailure("open"));
    }
    // Another app instance may have switched to it.
    if (library.id === registry.activeLibraryId) {
      throw new LibraryOperationError(libraryInUseFailure("next"));
    }
    return replaceLibrary(registry, { ...library, removedAt: new Date().toISOString() });
  });
}

/** `name` replaces the stored name, which another library may use by now. */
export async function restoreLibrary(
  userDataPath: string,
  libraryId: string,
  name?: string,
): Promise<LibraryProfileResult> {
  return changeLibrary(userDataPath, libraryId, (registry) => {
    const library = findLibrary(registry, libraryId);
    if (library.removedAt === null) {
      return registry;
    }
    requireRoomForLibrary(registry);
    const validName = requireValidName(name ?? library.name, registry, libraryId);
    return replaceLibrary(registry, { ...library, name: validName, removedAt: null });
  });
}
