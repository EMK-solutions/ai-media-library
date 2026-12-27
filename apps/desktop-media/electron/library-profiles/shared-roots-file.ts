import path from "node:path";
import { readTextWithRetry } from "../lib/atomic-file";

/** Holds the settings that all libraries share, and the folders of the default library. */
export function getSharedSettingsPath(userDataPath: string): string {
  return path.join(userDataPath, "media-settings.json");
}

export interface SharedSettings {
  /** `null` when the file is damaged. */
  values: Record<string, unknown> | null;
  /** The folders of the default library. `null` when they or the file are damaged, `[]` for a missing field. */
  roots: string[] | null;
}

export function parseSharedSettings(text: string): SharedSettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { values: null, roots: null };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { values: null, roots: null };
  }
  const values = parsed as Record<string, unknown>;
  const { libraryRoots } = values;
  if (libraryRoots === undefined) {
    return { values, roots: [] };
  }
  return { values, roots: Array.isArray(libraryRoots) ? (libraryRoots as string[]) : null };
}

/**
 * The folders of the default library. `null` for a damaged file, `[]` for a missing file or field.
 * Throws when the file exists but cannot be read, so that nobody takes its folders for missing.
 */
export async function readSharedRoots(userDataPath: string): Promise<string[] | null> {
  const text = await readTextWithRetry(getSharedSettingsPath(userDataPath));
  return text === null ? [] : parseSharedSettings(text).roots;
}
