import type { CatalogRestoreCandidate } from "./restore-renamed-catalog-pairs";
import { pairRenamedCatalogRows } from "./restore-renamed-catalog-pairs";

export interface DiskFileForRename {
  path: string;
  contentHash: string | null;
  byteSize: number | null;
}

/**
 * Pair catalog rows whose paths are no longer on disk with new disk files that share a content hash.
 * A pair is returned only when the file name and the rest of the path suffix identify one file.
 */
export function planCatalogHashMoves(params: {
  catalog: readonly CatalogRestoreCandidate[];
  diskFiles: readonly DiskFileForRename[];
}): Array<{ previousPath: string; newPath: string }> {
  const diskPaths = new Set(params.diskFiles.map((file) => file.path));
  const catalogPaths = new Set(params.catalog.map((row) => row.sourcePath));
  const missing = params.catalog.filter((row) => !diskPaths.has(row.sourcePath));
  const arrived: CatalogRestoreCandidate[] = [];
  for (const file of params.diskFiles) {
    if (catalogPaths.has(file.path)) continue;
    const hash = file.contentHash?.trim() ?? "";
    if (hash.length === 0) continue;
    arrived.push({
      id: file.path,
      sourcePath: file.path,
      contentHash: hash,
      byteSize: file.byteSize,
    });
  }
  return pairRenamedCatalogRows(missing, arrived).pairs.map((pair) => ({
    previousPath: pair.deletedPath,
    newPath: pair.createdPath,
  }));
}
