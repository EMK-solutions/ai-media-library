import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

/** Virus scanners on Windows can hold a file briefly, which makes the rename fail. */
const RENAME_RETRY_DELAYS_MS = [20, 40, 80, 160];
const RETRYABLE_RENAME_ERRORS = new Set(["EPERM", "EACCES", "EBUSY"]);

function isRetryableRenameError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code !== undefined && RETRYABLE_RENAME_ERRORS.has(code);
}

async function renameWithRetry(from: string, to: string, rename: typeof fs.rename): Promise<void> {
  for (const delayMs of RENAME_RETRY_DELAYS_MS) {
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

async function writeAndFlush(filePath: string, contents: string): Promise<void> {
  const handle = await fs.open(filePath, "wx");
  try {
    await handle.writeFile(contents, "utf-8");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/**
 * Writes a temp file next to the target and renames it over the target, so a reader never
 * sees half a file. When it fails, the old target stays as it was and the temp file is deleted.
 * `rename` can be replaced in tests.
 */
export async function writeFileAtomic(
  filePath: string,
  contents: string,
  rename: typeof fs.rename = fs.rename,
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeAndFlush(tempPath, contents);
    await renameWithRetry(tempPath, filePath, rename);
  } catch (error) {
    // A failed cleanup must not hide the real error.
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}
