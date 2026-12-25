import {
  canAddLibrary,
  validateLibraryName,
  type LibraryProfile,
} from "../../src/shared/library-profiles";
import {
  invalidNameFailure,
  LibraryOperationError,
  limitReachedFailure,
  unknownLibraryFailure,
} from "./library-failures";
import type { LibraryRegistry } from "./registry-format";

/** Steps of a list change. The `require` functions and `findLibrary` throw `LibraryOperationError`. */

export function findLibrary(registry: LibraryRegistry, libraryId: string): LibraryProfile {
  const library = registry.libraries.find((entry) => entry.id === libraryId);
  if (!library) {
    throw new LibraryOperationError(unknownLibraryFailure());
  }
  return library;
}

/** Returns the normalized name to store. */
export function requireValidName(name: string, registry: LibraryRegistry, exceptId?: string): string {
  const validation = validateLibraryName(name, registry.libraries, exceptId);
  if (!validation.ok) {
    throw new LibraryOperationError(invalidNameFailure(validation.problem));
  }
  return validation.name;
}

export function requireRoomForLibrary(registry: LibraryRegistry): void {
  if (!canAddLibrary(registry.libraries)) {
    throw new LibraryOperationError(limitReachedFailure());
  }
}

export function replaceLibrary(registry: LibraryRegistry, changed: LibraryProfile): LibraryRegistry {
  const libraries = registry.libraries.map((entry) => (entry.id === changed.id ? changed : entry));
  return { ...registry, libraries };
}
