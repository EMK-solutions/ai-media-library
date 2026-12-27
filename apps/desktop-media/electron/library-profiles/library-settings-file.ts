import { FILE_RETRY_DELAYS_MS, keepDamagedFile, readTextWithRetry, writeFileAtomic } from "../lib/atomic-file";

const LIBRARY_SETTINGS_VERSION = 1;

export type LibraryRootsFileRead =
  | { status: "ok"; roots: string[] }
  | { status: "missing" }
  | { status: "damaged" }
  | { status: "newer-version" }
  | { status: "unreadable"; detail: string };

function parseLibraryRoots(text: string): LibraryRootsFileRead {
  let value: { version?: unknown; libraryRoots?: unknown } | null;
  try {
    value = JSON.parse(text) as typeof value;
  } catch {
    return { status: "damaged" };
  }
  const version = value?.version;
  if (typeof version === "number" && Number.isInteger(version) && version > LIBRARY_SETTINGS_VERSION) {
    return { status: "newer-version" };
  }
  const roots = value?.libraryRoots;
  if (!Array.isArray(roots)) {
    return { status: "damaged" };
  }
  return { status: "ok", roots: roots.filter((root): root is string => typeof root === "string") };
}

/** Never throws. */
export async function readLibraryRootsFile(
  filePath: string,
  retryDelaysMs: readonly number[] = FILE_RETRY_DELAYS_MS,
): Promise<LibraryRootsFileRead> {
  try {
    const text = await readTextWithRetry(filePath, retryDelaysMs);
    return text === null ? { status: "missing" } : parseLibraryRoots(text);
  } catch (error) {
    return { status: "unreadable", detail: error instanceof Error ? error.message : String(error) };
  }
}

/** Replaces the file. A damaged one is renamed first, and when that fails, nothing is written. */
export async function replaceLibraryRootsFile(
  filePath: string,
  roots: string[],
  isDamaged: boolean,
): Promise<void> {
  if (isDamaged) {
    await keepDamagedFile(filePath);
  }
  const contents = { version: LIBRARY_SETTINGS_VERSION, libraryRoots: roots };
  await writeFileAtomic(filePath, `${JSON.stringify(contents, null, 2)}\n`);
}
