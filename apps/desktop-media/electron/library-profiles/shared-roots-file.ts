import fs from "node:fs/promises";
import path from "node:path";
import { keepDamagedFile, writeFileAtomic } from "../lib/atomic-file";

/** Holds the settings that all libraries share, and the folders of the default library. */
export function getSharedSettingsPath(userDataPath: string): string {
  return path.join(userDataPath, "media-settings.json");
}

/** The folders in the text of the shared settings file. `null` for a damaged file, `[]` for a missing field. */
export function parseSharedRoots(text: string): string[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const { libraryRoots } = parsed as { libraryRoots?: unknown };
  if (libraryRoots === undefined) {
    return [];
  }
  return Array.isArray(libraryRoots) ? (libraryRoots as string[]) : null;
}

/**
 * The folders of the default library. `null` for a damaged file, `[]` for a missing file or field.
 * Throws when the file exists but cannot be read, so that a save never drops roots it could not see.
 */
export async function readSharedRoots(userDataPath: string): Promise<string[] | null> {
  let text: string;
  try {
    text = await fs.readFile(getSharedSettingsPath(userDataPath), "utf-8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
  return parseSharedRoots(text);
}

/** Replaces the shared settings. A damaged file is renamed first, and when that fails, nothing is written. */
export async function replaceSharedSettingsFile(
  userDataPath: string,
  settings: object,
  isDamaged: boolean,
): Promise<void> {
  const filePath = getSharedSettingsPath(userDataPath);
  if (isDamaged) {
    await keepDamagedFile(filePath);
  }
  await writeFileAtomic(filePath, JSON.stringify(settings, null, 2));
}
