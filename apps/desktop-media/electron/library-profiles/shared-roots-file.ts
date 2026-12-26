import fs from "node:fs/promises";
import path from "node:path";

/** Holds the settings that all libraries share, and the folders of the default library. */
export function getSharedSettingsPath(userDataPath: string): string {
  return path.join(userDataPath, "media-settings.json");
}

/**
 * The folders of the default library. `null` for a damaged file, `[]` for a missing file or field.
 * Throws when the file exists but cannot be read, so that a save never drops roots it could not see.
 */
export async function readSharedRoots(userDataPath: string): Promise<string[] | null> {
  let raw: string;
  try {
    raw = await fs.readFile(getSharedSettingsPath(userDataPath), "utf-8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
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
