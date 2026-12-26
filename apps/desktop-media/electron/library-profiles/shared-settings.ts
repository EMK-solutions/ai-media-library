import { keepDamagedFile, readTextWithRetry, writeFileAtomic } from "../lib/atomic-file";
import { getSharedSettingsPath, parseSharedSettings, type SharedSettings } from "./shared-roots-file";

export interface StoredSharedSettings extends SharedSettings {
  isMissing: boolean;
}

/** What the file held after the last read or save. Only the app writes it, so this is still true while it is locked. */
let lastKnown: { filePath: string; text: string } | null = null;
/** This file was read as damaged, so the window may hold defaults, until a save replaced it. */
let damagedFilePath: string | null = null;
let settingsDamaged = false;

async function readText(filePath: string): Promise<string | null> {
  try {
    const text = await readTextWithRetry(filePath);
    lastKnown = text === null ? null : { filePath, text };
    return text;
  } catch (error) {
    if (lastKnown?.filePath !== filePath) {
      throw error;
    }
    console.warn(`[settings] ${filePath} could not be read. Its last known contents are used.`, error);
    return lastKnown.text;
  }
}

/**
 * A missing file is a first launch and gives no values. Throws when the file cannot be read and its contents are not
 * known: the defaults must never take the place of settings that nobody has seen.
 */
export async function readSharedSettings(userDataPath: string): Promise<StoredSharedSettings> {
  const filePath = getSharedSettingsPath(userDataPath);
  const text = await readText(filePath);
  if (text === null) {
    return { values: {}, roots: [], isMissing: true };
  }
  const settings = parseSharedSettings(text);
  if (settings.roots === null) {
    damagedFilePath = filePath;
  }
  return { ...settings, isMissing: false };
}

/**
 * `stored` is the read right before this save. A file that was damaged is renamed first, also when it was repaired
 * since then, because the new settings come from the defaults. When that fails, nothing is written.
 */
export async function replaceSharedSettings(
  userDataPath: string,
  settings: object,
  stored: StoredSharedSettings,
): Promise<void> {
  const filePath = getSharedSettingsPath(userDataPath);
  if (damagedFilePath === filePath && !stored.isMissing) {
    await keepDamagedFile(filePath);
  }
  const text = JSON.stringify(settings, null, 2);
  await writeFileAtomic(filePath, text);
  lastKnown = { filePath, text };
  damagedFilePath = null;
}

/** The app went on with the defaults, because the file is damaged. Stays until the app restarts. */
export function markSharedSettingsDamaged(): void {
  settingsDamaged = true;
}

export function wereSharedSettingsDamaged(): boolean {
  return settingsDamaged;
}

export function __resetSharedSettingsForTesting(): void {
  lastKnown = null;
  damagedFilePath = null;
  settingsDamaged = false;
}
