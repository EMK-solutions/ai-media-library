import type { MetadataScanPhase } from "../../src/shared/ipc";

/** Files larger than this are fingerprinted and read after the smaller files finish. */
export const METADATA_SCAN_LARGE_FILE_MIN_BYTES = 64 * 1024 * 1024;
/** Files larger than this are fingerprinted in the last step, not during the earlier passes. */
export const METADATA_SCAN_FINGERPRINT_CAP_BYTES = 128 * 1024 * 1024;

export function partitionMetadataScanEntries<T extends { path: string }>(
  entries: readonly T[],
  sizeBytesByPath: ReadonlyMap<string, number>,
  largeFileMinBytes = METADATA_SCAN_LARGE_FILE_MIN_BYTES,
): { smallEntries: T[]; largeEntries: T[] } {
  const smallEntries: T[] = [];
  const largeEntries: T[] = [];
  for (const entry of entries) {
    const sizeBytes = sizeBytesByPath.get(entry.path) ?? 0;
    if (sizeBytes > largeFileMinBytes) largeEntries.push(entry);
    else smallEntries.push(entry);
  }
  return { smallEntries, largeEntries };
}

export async function readMetadataScanEntrySizes(
  paths: readonly string[],
  statFile: (filePath: string) => Promise<{ size: number }>,
): Promise<Map<string, number>> {
  const sizeBytesByPath = new Map<string, number>();
  for (const filePath of paths) {
    try {
      const stat = await statFile(filePath);
      sizeBytesByPath.set(filePath, stat.size);
    } catch {
      sizeBytesByPath.set(filePath, 0);
    }
  }
  return sizeBytesByPath;
}

/**
 * Step list for one scan. Known once file sizes are known, and unchanged for the run.
 * An empty file list keeps the usual preparing and scanning steps.
 */
export function entriesOverFingerprintCap<T extends { path: string }>(
  entries: readonly T[],
  sizeBytesByPath: ReadonlyMap<string, number>,
  capBytes = METADATA_SCAN_FINGERPRINT_CAP_BYTES,
): T[] {
  return entries.filter((entry) => (sizeBytesByPath.get(entry.path) ?? 0) > capBytes);
}

/** Catalog rows with no stored fingerprint. Missing paths count as empty. */
export function entriesMissingContentHash<T extends { path: string }>(
  entries: readonly T[],
  contentHashByPath: ReadonlyMap<string, string | null>,
): T[] {
  return entries.filter((entry) => (contentHashByPath.get(entry.path)?.trim() ?? "").length === 0);
}

export function planMetadataScanPhases(input: {
  gpsGeocodingEnabled: boolean;
  smallFileCount: number;
  largeFileCount: number;
  /** Files over 128 MiB that this job will fingerprint in the last step. */
  oversizedHashCount?: number;
}): MetadataScanPhase[] {
  const phases: MetadataScanPhase[] = [];
  const includeStandardPasses = input.smallFileCount > 0 || input.largeFileCount === 0;
  if (includeStandardPasses) {
    phases.push("preparing", "scanning");
  }
  if (input.largeFileCount > 0) phases.push("large-files");
  if (input.gpsGeocodingEnabled) phases.push("geocoding");
  if ((input.oversizedHashCount ?? 0) > 0) phases.push("hashing-large");
  phases.push("finalizing");
  return phases;
}

export function metadataScanPhaseStep(phases: readonly MetadataScanPhase[], phase: MetadataScanPhase): number {
  const index = phases.indexOf(phase);
  return index < 0 ? 1 : index + 1;
}
