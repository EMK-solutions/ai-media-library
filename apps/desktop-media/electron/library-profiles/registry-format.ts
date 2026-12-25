import {
  DEFAULT_LIBRARY_PROFILE_ID,
  DEFAULT_LIBRARY_PROFILE_NAME,
  type LibraryProfile,
} from "../../src/shared/library-profiles";
import { isValidLibraryDataDir } from "./library-files";

const REGISTRY_VERSION = 1;
const LIBRARY_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

export function isValidLibraryId(id: string): boolean {
  return LIBRARY_ID_PATTERN.test(id);
}

export interface LibraryRegistry {
  version: 1;
  activeLibraryId: string;
  libraries: LibraryProfile[];
}

export type ParsedLibraryRegistry =
  | { status: "ok"; registry: LibraryRegistry }
  | { status: "damaged" }
  | { status: "newer-version" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateString(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isDateStringOrNull(value: unknown): value is string | null {
  return value === null || isDateString(value);
}

function parseLibraryProfile(value: unknown): LibraryProfile | null {
  if (!isRecord(value)) {
    return null;
  }
  const { id, name, dataDir, createdAt, initializedAt, removedAt } = value;
  if (
    typeof id !== "string" ||
    !isValidLibraryId(id) ||
    typeof name !== "string" ||
    name.trim() === "" ||
    typeof dataDir !== "string" ||
    !isValidLibraryDataDir(dataDir) ||
    !isDateString(createdAt) ||
    !isDateStringOrNull(initializedAt) ||
    !isDateStringOrNull(removedAt)
  ) {
    return null;
  }
  // Only the default library lives directly in userData, and it cannot be removed.
  const isDefault = id === DEFAULT_LIBRARY_PROFILE_ID;
  if (isDefault !== (dataDir === ".") || (isDefault && removedAt !== null)) {
    return null;
  }
  return { id, name, dataDir, createdAt, initializedAt, removedAt };
}

function parseLibraryProfiles(value: unknown): LibraryProfile[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const libraries: LibraryProfile[] = [];
  for (const entry of value) {
    const library = parseLibraryProfile(entry);
    if (library === null) {
      return null;
    }
    libraries.push(library);
  }
  const ids = new Set(libraries.map((library) => library.id));
  const dataDirs = new Set(libraries.map((library) => library.dataDir));
  const isUnique = ids.size === libraries.length && dataDirs.size === libraries.length;
  return isUnique && ids.has(DEFAULT_LIBRARY_PROFILE_ID) ? libraries : null;
}

/** One bad entry makes the whole file damaged, so that no library disappears silently. */
export function parseLibraryRegistry(raw: string): ParsedLibraryRegistry {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { status: "damaged" };
  }
  if (!isRecord(value)) {
    return { status: "damaged" };
  }
  const { version, activeLibraryId } = value;
  if (typeof version === "number" && Number.isInteger(version) && version > REGISTRY_VERSION) {
    return { status: "newer-version" };
  }
  const libraries = version === REGISTRY_VERSION ? parseLibraryProfiles(value.libraries) : null;
  const active = libraries?.find((library) => library.id === activeLibraryId);
  if (!libraries || !active || active.removedAt !== null) {
    return { status: "damaged" };
  }
  return {
    status: "ok",
    registry: { version: REGISTRY_VERSION, activeLibraryId: active.id, libraries },
  };
}

/** Throws when the registry would not parse back as "ok". */
export function serializeLibraryRegistry(registry: LibraryRegistry): string {
  const text = `${JSON.stringify(registry, null, 2)}\n`;
  if (parseLibraryRegistry(text).status !== "ok") {
    throw new Error("Refused to save an invalid list of libraries.");
  }
  return text;
}

export function createInitialRegistry(options: {
  now: string;
  defaultDatabaseExists: boolean;
}): LibraryRegistry {
  return {
    version: REGISTRY_VERSION,
    activeLibraryId: DEFAULT_LIBRARY_PROFILE_ID,
    libraries: [
      {
        id: DEFAULT_LIBRARY_PROFILE_ID,
        name: DEFAULT_LIBRARY_PROFILE_NAME,
        dataDir: ".",
        createdAt: options.now,
        initializedAt: options.defaultDatabaseExists ? options.now : null,
        removedAt: null,
      },
    ],
  };
}
