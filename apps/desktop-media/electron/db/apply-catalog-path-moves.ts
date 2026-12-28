import fs from "node:fs";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { upsertSource, updateSourcePath } from "./media-item-sources";
import { planCatalogHashMoves } from "./plan-catalog-hash-moves";
import type { CatalogRestoreCandidate } from "./restore-renamed-catalog-pairs";

export interface CatalogPathMove {
  previousPath: string;
  newPath: string;
}

interface ObservedHash {
  strongHash: string | null;
  fileSize: number | null;
}

function fileNameOf(filePath: string): string {
  return filePath.split(/[\\/]+/).pop() ?? filePath;
}

function relocateFsObject(
  db: ReturnType<typeof getDesktopDatabase>,
  libraryId: string,
  previousPath: string,
  newPath: string,
  now: string,
): void {
  const atNew = db
    .prepare(`SELECT id FROM fs_objects WHERE library_id = ? AND current_path = ? LIMIT 1`)
    .get(libraryId, newPath) as { id: string } | undefined;
  if (atNew) {
    db.prepare(`DELETE FROM fs_objects WHERE library_id = ? AND current_path = ?`).run(libraryId, previousPath);
    return;
  }
  db.prepare(
    `UPDATE fs_objects SET current_path = ?, deleted_at = NULL, updated_at = ? WHERE library_id = ? AND current_path = ?`,
  ).run(newPath, now, libraryId, previousPath);
}

/** Point existing catalog rows at new paths. Pipeline columns on those rows are left in place. */
export function applyCatalogPathMoves(
  moves: readonly CatalogPathMove[],
  libraryId = DEFAULT_LIBRARY_ID,
): number {
  if (moves.length === 0) return 0;
  const db = getDesktopDatabase();
  const now = new Date().toISOString();
  const findItem = db.prepare(
    `SELECT id FROM media_items WHERE library_id = ? AND source_path = ? LIMIT 1`,
  );
  const findSourceOwner = db.prepare(
    `SELECT media_item_id FROM media_item_sources WHERE library_id = ? AND source_path = ? LIMIT 1`,
  );
  // Overlapping scans of older versions left sources whose entry was never stored. They would block a move forever.
  const deleteOrphanSource = db.prepare(
    `DELETE FROM media_item_sources
     WHERE library_id = ? AND source_path = ?
       AND NOT EXISTS (SELECT 1 FROM media_items m WHERE m.id = media_item_sources.media_item_id)`,
  );
  const moveItem = db.prepare(
    `UPDATE media_items
     SET source_path = ?, filename = ?, updated_at = ?
     WHERE library_id = ? AND id = ? AND source_path = ?`,
  );
  let applied = 0;
  const tx = db.transaction(() => {
    for (const move of moves) {
      if (move.previousPath === move.newPath) continue;
      const atPrev = findItem.get(libraryId, move.previousPath) as { id: string } | undefined;
      if (!atPrev) continue;
      deleteOrphanSource.run(libraryId, move.newPath);
      const destItem = findItem.get(libraryId, move.newPath) as { id: string } | undefined;
      const destSource = findSourceOwner.get(libraryId, move.newPath) as
        | { media_item_id: string }
        | undefined;
      if ((destItem && destItem.id !== atPrev.id) || (destSource && destSource.media_item_id !== atPrev.id)) {
        continue;
      }
      const source = updateSourcePath({
        oldPath: move.previousPath,
        newPath: move.newPath,
        libraryId,
      });
      const changed = moveItem.run(
        move.newPath,
        fileNameOf(move.newPath),
        now,
        libraryId,
        atPrev.id,
        move.previousPath,
      ).changes;
      if (!source) {
        upsertSource({ mediaItemId: atPrev.id, sourcePath: move.newPath, isPrimary: true, libraryId });
      }
      relocateFsObject(db, libraryId, move.previousPath, move.newPath, now);
      if (changed > 0) applied += 1;
    }
  });
  tx();
  return applied;
}

function loadCatalog(rootFolderPath: string, libraryId: string): CatalogRestoreCandidate[] {
  const sep = rootFolderPath.includes("\\") ? "\\" : "/";
  const exact = rootFolderPath.endsWith(sep) ? rootFolderPath.slice(0, -1) : rootFolderPath;
  const prefix = `${exact}${sep}`;
  const like = `${prefix.replace(/[%_~]/g, "~$&")}%`;
  const rows = getDesktopDatabase()
    .prepare(
      `SELECT id, source_path, content_hash, byte_size
       FROM media_items
       WHERE library_id = ?
         AND deleted_at IS NULL
         AND content_hash IS NOT NULL
         AND length(trim(content_hash)) > 0
         AND (source_path = ? OR source_path LIKE ? ESCAPE '~')`,
    )
    .all(libraryId, exact, like) as Array<{
    id: string;
    source_path: string;
    content_hash: string;
    byte_size: number | null;
  }>;
  return rows.map((row) => ({
    id: row.id,
    sourcePath: row.source_path,
    contentHash: row.content_hash,
    byteSize: row.byte_size,
  }));
}

/** True when the photo is still under its old name, in a subfolder that this scan does not read. */
function isCopy(previousPath: string, newPath: string): boolean {
  const isOtherCase = previousPath.toLowerCase() === newPath.toLowerCase();
  return !isOtherCase && fs.existsSync(previousPath);
}

/**
 * Keep pipeline data on renamed files. Quick-scan pairs are applied first.
 * Files the quick scan left unpaired are then matched by content hash and path suffix.
 */
export function preserveCatalogRowsForRenames(params: {
  catalogMoves: readonly CatalogPathMove[];
  rootFolderPath: string;
  diskPaths: readonly string[];
  observedByPath: Record<string, ObservedHash | undefined>;
  libraryId?: string;
}): { movedByQuickScan: number; movedByHash: number } {
  const libraryId = params.libraryId ?? DEFAULT_LIBRARY_ID;
  const movedByQuickScan = applyCatalogPathMoves(params.catalogMoves, libraryId);
  const hashMoves = planCatalogHashMoves({
    catalog: loadCatalog(params.rootFolderPath, libraryId),
    diskFiles: params.diskPaths.map((filePath) => ({
      path: filePath,
      contentHash: params.observedByPath[filePath]?.strongHash ?? null,
      byteSize: params.observedByPath[filePath]?.fileSize ?? null,
    })),
  }).filter(({ previousPath, newPath }) => !isCopy(previousPath, newPath));
  const movedByHash = applyCatalogPathMoves(hashMoves, libraryId);
  return { movedByQuickScan, movedByHash };
}
