import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

/** Virus scanners on Windows can hold a file briefly, which makes a rename or a read fail. */
export const FILE_RETRY_DELAYS_MS = [20, 40, 80, 160];
const RETRYABLE_RENAME_ERRORS = new Set(["EPERM", "EACCES", "EBUSY"]);

function isRetryableRenameError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code !== undefined && RETRYABLE_RENAME_ERRORS.has(code);
}

async function renameWithRetry(from: string, to: string, rename: typeof fs.rename): Promise<void> {
  for (const delayMs of FILE_RETRY_DELAYS_MS) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (!isRetryableRenameError(error)) {
        throw error;
      }
      await delay(delayMs);
    }
  }
  await rename(from, to);
}

/** `null` for a missing file. Any other error may be a short lock, so the read is tried again. */
export async function readTextWithRetry(
  filePath: string,
  retryDelaysMs: readonly number[] = FILE_RETRY_DELAYS_MS,
): Promise<string | null> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fs.readFile(filePath, "utf-8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }
      const delayMs = retryDelaysMs[attempt];
      if (delayMs === undefined) {
        throw error;
      }
      await delay(delayMs);
    }
  }
}

async function writeAndFlush(filePath: string, contents: string): Promise<void> {
  const handle = await fs.open(filePath, "wx");
  try {
    await handle.writeFile(contents, "utf-8");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/** The real file behind a link, so that a rename does not replace the link. A missing file is its own target. */
async function resolveLinkTarget(filePath: string): Promise<string> {
  try {
    // Not every drive supports realpath, so only a link depends on it.
    const stats = await fs.lstat(filePath);
    return stats.isSymbolicLink() ? await fs.realpath(filePath) : filePath;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return filePath;
    }
    throw error;
  }
}

/** Renames a damaged file to `<file>.damaged-<timestamp>`, so that a new one can be written. */
export async function keepDamagedFile(filePath: string): Promise<void> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  await renameWithRetry(filePath, `${filePath}.damaged-${timestamp}`, fs.rename);
}

/**
 * Writes a temp file next to the target and renames it over the target, so a reader never
 * sees half a file. When it fails, the old target stays as it was and the temp file is deleted.
 * A link is kept: its target is replaced.
 * `rename` can be replaced in tests.
 */
export async function writeFileAtomic(
  filePath: string,
  contents: string,
  rename: typeof fs.rename = fs.rename,
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const targetPath = await resolveLinkTarget(filePath);
  const tempPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeAndFlush(tempPath, contents);
    await renameWithRetry(tempPath, targetPath, rename);
  } catch (error) {
    // A failed cleanup must not hide the real error.
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}
