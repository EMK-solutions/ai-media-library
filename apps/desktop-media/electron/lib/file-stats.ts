import type { BigIntStats } from "node:fs";
import fs from "node:fs/promises";

export interface FileStats {
  isFile: boolean;
  size: number;
  mtimeMs: number;
  ctimeMs: number;
  volumeId: string;
  /** Exact, never rounded. `null` when the drive gives none, because then all its files have the same one. */
  osFileId: string | null;
}

/**
 * The numbers of `fs.stat` are rounded above 2^53, and file IDs on Windows are often larger. Then two
 * files can have the same ID, so it is read as a bigint.
 */
export async function readFileStats(filePath: string): Promise<FileStats> {
  return toFileStats(await fs.stat(filePath, { bigint: true }));
}

function toFileStats(stats: BigIntStats): FileStats {
  return {
    isFile: stats.isFile(),
    size: Number(stats.size),
    mtimeMs: toMs(stats.mtimeNs),
    ctimeMs: toMs(stats.ctimeNs),
    volumeId: String(toUnsigned(stats.dev)),
    osFileId: toFileId(stats.ino),
  };
}

/** Node gives these numbers signed, but an ordinary stat gives them unsigned. */
function toUnsigned(value: bigint): bigint {
  return BigInt.asUintN(64, value);
}

/** `null` for 0 and for all bits set. With these, a drive says that it has no ID for the file. */
export function toFileId(ino: bigint): string | null {
  const id = toUnsigned(ino);
  return id === BigInt(0) || id === toUnsigned(BigInt(-1)) ? null : String(id);
}

/** The same calculation as in Node, so that a time is equal to one from an ordinary `fs.stat`. */
function toMs(timeNs: bigint): number {
  const nsPerSecond = BigInt(1_000_000_000);
  return Number(timeNs / nsPerSecond) * 1000 + Number(timeNs % nsPerSecond) / 1_000_000;
}
