import fs from "node:fs";
import path from "node:path";
import { LIBRARY_REGISTRY_FILE_NAME } from "./library-files";
import {
  parseLibraryRegistry,
  type LibraryRegistry,
  type ParsedLibraryRegistry,
} from "./registry-format";

export type LibraryRegistryFailureReason = "damaged" | "unreadable" | "newer-version";
type Failure = { status: "failed"; reason: LibraryRegistryFailureReason; message: string };
export type LibraryRegistryReadResult =
  | { status: "missing" }
  | { status: "loaded"; registry: LibraryRegistry; source: "primary" | "backup" }
  | Failure;
type FileReadResult =
  | { status: "missing" }
  | Exclude<ParsedLibraryRegistry, { status: "newer-version" }>
  | Failure;

export class LibraryRegistryError extends Error {
  constructor(readonly reason: LibraryRegistryFailureReason, message: string) {
    super(message);
    this.name = "LibraryRegistryError";
  }
}

export function getRegistryPaths(userDataPath: string): { primary: string; backup: string } {
  const primary = path.join(userDataPath, LIBRARY_REGISTRY_FILE_NAME);
  return { primary, backup: `${primary}.bak` };
}

function readRegistryFile(filePath: string): FileReadResult {
  let text: string;
  try {
    text = fs.readFileSync(filePath, "utf-8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? "unknown error";
    if (code === "ENOENT") {
      return { status: "missing" };
    }
    const message = `The list of libraries could not be read: ${filePath} (${code}).`;
    return { status: "failed", reason: "unreadable", message };
  }
  const parsed = parseLibraryRegistry(text);
  if (parsed.status === "newer-version") {
    const message = `The list of libraries was written by a newer version of the app: ${filePath}. Update the app to open it.`;
    return { status: "failed", reason: "newer-version", message };
  }
  return parsed;
}

/** Synchronous, because the active library must be known before the window exists. */
export function readLibraryRegistry(userDataPath: string): LibraryRegistryReadResult {
  const paths = getRegistryPaths(userDataPath);
  const primary = readRegistryFile(paths.primary);
  if (primary.status === "ok") {
    return { status: "loaded", registry: primary.registry, source: "primary" };
  }
  // The backup is only for a damaged or missing list. In other cases the primary may be a
  // good, newer list, and a later save of the older backup would overwrite it.
  if (primary.status === "failed") {
    return primary;
  }
  const backup = readRegistryFile(paths.backup);
  if (backup.status === "ok") {
    console.warn(`[libraries] ${paths.primary} is ${primary.status}. Using ${paths.backup}.`);
    return { status: "loaded", registry: backup.registry, source: "backup" };
  }
  if (backup.status === "failed") {
    return backup;
  }
  if (primary.status === "missing" && backup.status === "missing") {
    return primary;
  }
  const message = `The list of libraries is damaged and has no usable backup: ${paths.primary}. Nothing was changed.`;
  return { status: "failed", reason: "damaged", message };
}
