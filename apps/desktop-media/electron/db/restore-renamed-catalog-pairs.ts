export interface CatalogRestoreCandidate {
  id: string;
  sourcePath: string;
  contentHash: string;
  byteSize: number | null;
}

export interface CatalogRestorePair {
  deletedId: string;
  createdId: string;
  deletedPath: string;
  createdPath: string;
}

export interface CatalogRestorePairing {
  pairs: CatalogRestorePair[];
  /** Deleted rows that shared a hash with a new row, but not a single path. */
  ambiguous: number;
}

interface SuffixEdge {
  deleted: CatalogRestoreCandidate;
  created: CatalogRestoreCandidate;
  len: number;
}

function pathSegments(filePath: string): string[] {
  return filePath.split(/[\\/]+/).filter((part) => part.length > 0);
}

function suffixLength(left: readonly string[], right: readonly string[]): number {
  let count = 0;
  while (
    count < left.length &&
    count < right.length &&
    left[left.length - 1 - count]!.toLowerCase() === right[right.length - 1 - count]!.toLowerCase()
  ) {
    count += 1;
  }
  return count;
}

function sameByteSize(left: number | null, right: number | null): boolean {
  if (left == null || right == null) return true;
  return left === right;
}

function fileNameKey(filePath: string): string {
  const segments = pathSegments(filePath);
  return (segments[segments.length - 1] ?? "").toLowerCase();
}

function pairBucket(
  deleted: readonly CatalogRestoreCandidate[],
  created: readonly CatalogRestoreCandidate[],
): CatalogRestorePairing {
  const edges: SuffixEdge[] = [];
  for (const dead of deleted) {
    const deadSegments = pathSegments(dead.sourcePath);
    for (const live of created) {
      if (!sameByteSize(dead.byteSize, live.byteSize)) continue;
      const len = suffixLength(deadSegments, pathSegments(live.sourcePath));
      if (len < 1) continue;
      edges.push({ deleted: dead, created: live, len });
    }
  }
  edges.sort((a, b) => b.len - a.len || a.deleted.id.localeCompare(b.deleted.id));
  const usedDeleted = new Set<string>();
  const usedCreated = new Set<string>();
  const pairs: CatalogRestorePair[] = [];
  for (const edge of edges) {
    if (usedDeleted.has(edge.deleted.id) || usedCreated.has(edge.created.id)) continue;
    const contested = edges.some(
      (other) =>
        other !== edge &&
        other.len === edge.len &&
        !usedDeleted.has(other.deleted.id) &&
        !usedCreated.has(other.created.id) &&
        (other.deleted.id === edge.deleted.id || other.created.id === edge.created.id),
    );
    if (contested) continue;
    usedDeleted.add(edge.deleted.id);
    usedCreated.add(edge.created.id);
    pairs.push({
      deletedId: edge.deleted.id,
      createdId: edge.created.id,
      deletedPath: edge.deleted.sourcePath,
      createdPath: edge.created.sourcePath,
    });
  }
  const hadEdge = new Set(edges.map((edge) => edge.deleted.id));
  let ambiguous = 0;
  for (const id of hadEdge) {
    if (!usedDeleted.has(id)) ambiguous += 1;
  }
  return { pairs, ambiguous };
}

/**
 * Pair a soft-deleted catalog row with a newer row only when the content hash matches
 * and the shared path suffix (file name, then parent folders) identifies one file.
 */
export function pairRenamedCatalogRows(
  deleted: readonly CatalogRestoreCandidate[],
  created: readonly CatalogRestoreCandidate[],
): CatalogRestorePairing {
  const deletedByKey = new Map<string, CatalogRestoreCandidate[]>();
  const createdByKey = new Map<string, CatalogRestoreCandidate[]>();
  const push = (
    groups: Map<string, CatalogRestoreCandidate[]>,
    row: CatalogRestoreCandidate,
  ): void => {
    const key = `${row.contentHash}\0${fileNameKey(row.sourcePath)}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  };
  for (const row of deleted) push(deletedByKey, row);
  for (const row of created) push(createdByKey, row);

  const pairs: CatalogRestorePair[] = [];
  let ambiguous = 0;
  for (const [key, deletedRows] of deletedByKey) {
    const createdRows = createdByKey.get(key);
    if (!createdRows || createdRows.length === 0) continue;
    const bucket = pairBucket(deletedRows, createdRows);
    pairs.push(...bucket.pairs);
    ambiguous += bucket.ambiguous;
  }
  return { pairs, ambiguous };
}
