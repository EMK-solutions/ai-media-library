import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import path from "node:path";
import { readFileStats, type FileStats } from "../lib/file-stats";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { updateSourcePath } from "./media-item-sources";

/** SQLite default SQLITE_MAX_VARIABLE_NUMBER is often 999; keep IN lists under that (incl. library_id). */
const OBSERVED_PATHS_QUERY_CHUNK = 900;

interface ObservedFile {
  absolutePath: string;
  stats: FileStats;
  quickFingerprint: string;
}

type DesktopSqliteDatabase = ReturnType<typeof getDesktopDatabase>;

function getFsObjectPersistence(db: DesktopSqliteDatabase) {
  const findActiveByOsId = db.prepare(
    `SELECT id, current_path
     FROM fs_objects
     WHERE library_id = ? AND volume_id = ? AND os_file_id = ? AND deleted_at IS NULL
     LIMIT 1`,
  );
  const findActiveByPath = db.prepare(
    `SELECT id FROM fs_objects WHERE library_id = ? AND current_path = ? AND deleted_at IS NULL LIMIT 1`,
  );
  const findActiveByRoundedId = db.prepare(
    `SELECT id, current_path, strong_hash
     FROM fs_objects
     WHERE library_id = ? AND volume_id = ? AND os_file_id = ? AND quick_fingerprint = ? AND deleted_at IS NULL`,
  );
  const findDeletedByQuickFingerprint = db.prepare(
    `SELECT id, strong_hash
     FROM fs_objects
     WHERE library_id = ?
       AND quick_fingerprint = ?
       AND deleted_at IS NOT NULL
       AND deleted_at >= ?
     ORDER BY deleted_at DESC`,
  );
  const insertOrUpdateByPath = db.prepare(
    `INSERT INTO fs_objects (
      id,
      library_id,
      current_path,
      volume_id,
      os_file_id,
      file_size,
      mtime_ms,
      ctime_ms,
      quick_fingerprint,
      strong_hash,
      last_seen_at,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(library_id, current_path) DO UPDATE SET
      volume_id = excluded.volume_id,
      os_file_id = excluded.os_file_id,
      file_size = excluded.file_size,
      mtime_ms = excluded.mtime_ms,
      ctime_ms = excluded.ctime_ms,
      quick_fingerprint = excluded.quick_fingerprint,
      strong_hash = excluded.strong_hash,
      deleted_at = NULL,
      last_seen_at = excluded.last_seen_at,
      updated_at = excluded.updated_at`,
  );
  const updateExistingById = db.prepare(
    `UPDATE fs_objects
     SET current_path = ?,
         volume_id = ?,
         os_file_id = ?,
         file_size = ?,
         mtime_ms = ?,
         ctime_ms = ?,
         quick_fingerprint = ?,
         strong_hash = COALESCE(?, strong_hash),
         deleted_at = NULL,
         last_seen_at = ?,
         updated_at = ?
     WHERE id = ?`,
  );
  // Another entry can still hold the path: a deleted one, or one whose file has another name now. Without this, the
  // update above fails and the file gets no hash. An active entry stays active, so its file is found by its ID.
  const freePath = db.prepare(
    `UPDATE fs_objects SET current_path = current_path || '#removed-' || id
     WHERE library_id = ? AND current_path = ? AND id <> ?`,
  );
  return {
    freePath,
    findActiveByOsId,
    findActiveByPath,
    findActiveByRoundedId,
    findDeletedByQuickFingerprint,
    insertOrUpdateByPath,
    updateExistingById,
  };
}

/**
 * A file that was moved after an older version stored its ID rounded (`~` before the number). Many files can
 * have that number, so its content must be the same too, and its old path must be free.
 */
async function findByRoundedId(
  p: ReturnType<typeof getFsObjectPersistence>,
  libraryId: string,
  item: ObservedFile,
  strongHash: string | null,
): Promise<{ id: string; current_path: string } | undefined> {
  const { volumeId, osFileId } = item.stats;
  if (osFileId === null) return undefined;
  const rows = p.findActiveByRoundedId.all(
    libraryId,
    String(Number(volumeId)),
    `~${Number(osFileId)}`,
    item.quickFingerprint,
  ) as Array<{ id: string; current_path: string; strong_hash: string | null }>;
  // Large files have no hash here, and the stored one can be out of date. Then the ID, size and time decide.
  const candidates = rows.filter((row) => !strongHash || !row.strong_hash || row.strong_hash === strongHash);
  const [found] = candidates;
  return candidates.length === 1 && (await isOldPathFree(found.current_path, item)) ? found : undefined;
}

/** On Windows the old path still exists after a rename that only changes upper and lower case. */
async function isOldPathFree(oldPath: string, item: ObservedFile): Promise<boolean> {
  try {
    const { osFileId } = await readFileStats(oldPath);
    return oldPath.toLowerCase() === item.absolutePath.toLowerCase() && osFileId === item.stats.osFileId;
  } catch {
    return true;
  }
}

async function persistObservedFileIntoFsObjects(params: {
  libraryId: string;
  item: ObservedFile;
  persistence: ReturnType<typeof getFsObjectPersistence>;
  recentTombstoneThreshold: string;
  onPathMove?: (previousPath: string, newPath: string) => void;
}): Promise<string | null> {
  const { libraryId, item, persistence: p, recentTombstoneThreshold, onPathMove } = params;
  const now = new Date().toISOString();
  const strongHash = await maybeComputeStrongHash(item.absolutePath, item.stats.size);

  // Without an ID (null) this finds nothing.
  const byOsId = p.findActiveByOsId.get(libraryId, item.stats.volumeId, item.stats.osFileId) as
    | { id: string; current_path: string }
    | undefined;
  const byPath = p.findActiveByPath.get(libraryId, item.absolutePath) as { id: string } | undefined;
  const sameFile = byOsId ?? (byPath ? undefined : await findByRoundedId(p, libraryId, item, strongHash));
  if (sameFile) {
    const oldPath = sameFile.current_path;
    p.freePath.run(libraryId, item.absolutePath, sameFile.id);
    p.updateExistingById.run(
      item.absolutePath,
      item.stats.volumeId,
      item.stats.osFileId,
      item.stats.size,
      Math.trunc(item.stats.mtimeMs),
      Math.trunc(item.stats.ctimeMs),
      item.quickFingerprint,
      strongHash,
      now,
      now,
      sameFile.id,
    );

    if (oldPath !== item.absolutePath) {
      onPathMove?.(oldPath.replace(/#removed-[0-9a-f-]+$/, ""), item.absolutePath);
      propagatePathChange(oldPath, item.absolutePath, libraryId);
    }
    return strongHash;
  }

  if (byPath) {
    p.updateExistingById.run(
      item.absolutePath,
      item.stats.volumeId,
      item.stats.osFileId,
      item.stats.size,
      Math.trunc(item.stats.mtimeMs),
      Math.trunc(item.stats.ctimeMs),
      item.quickFingerprint,
      strongHash,
      now,
      now,
      byPath.id,
    );
    return strongHash;
  }

  const deletedCandidates = p.findDeletedByQuickFingerprint.all(
    libraryId,
    item.quickFingerprint,
    recentTombstoneThreshold,
  ) as Array<{ id: string; strong_hash: string | null }>;

  const resurrectCandidate = pickResurrectCandidate(deletedCandidates, strongHash);
  if (resurrectCandidate) {
    p.freePath.run(libraryId, item.absolutePath, resurrectCandidate.id);
    p.updateExistingById.run(
      item.absolutePath,
      item.stats.volumeId,
      item.stats.osFileId,
      item.stats.size,
      Math.trunc(item.stats.mtimeMs),
      Math.trunc(item.stats.ctimeMs),
      item.quickFingerprint,
      strongHash,
      now,
      now,
      resurrectCandidate.id,
    );
    return strongHash;
  }

  p.insertOrUpdateByPath.run(
    randomUUID(),
    libraryId,
    item.absolutePath,
    item.stats.volumeId,
    item.stats.osFileId,
    item.stats.size,
    Math.trunc(item.stats.mtimeMs),
    Math.trunc(item.stats.ctimeMs),
    item.quickFingerprint,
    strongHash,
    now,
    now,
    now,
  );
  return strongHash;
}

/**
 * Re-stat, re-hash, and upsert one or more `fs_objects` rows without folder tombstoning.
 * Use after embedded metadata writes so `strong_hash` / mtime match disk before `upsertMediaItemFromFilePath`.
 */
export async function refreshObservedStateForPaths(
  filePaths: string[],
  libraryId = DEFAULT_LIBRARY_ID,
): Promise<Record<string, ObservedFileState>> {
  if (filePaths.length === 0) {
    return {};
  }

  const db = getDesktopDatabase();
  const p = getFsObjectPersistence(db);
  const recentTombstoneThreshold = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
  const touchedStrongHashes = new Set<string>();

  for (const absolutePath of filePaths) {
    const trimmed = absolutePath.trim();
    if (!trimmed) {
      continue;
    }
    try {
      const stats = await readFileStats(trimmed);
      if (!stats.isFile) {
        continue;
      }
      const quickFingerprint = `${stats.size}:${Math.trunc(stats.mtimeMs)}`;
      const item: ObservedFile = {
        absolutePath: trimmed,
        stats,
        quickFingerprint,
      };
      const strongHash = await persistObservedFileIntoFsObjects({
        libraryId,
        item,
        persistence: p,
        recentTombstoneThreshold,
      });
      if (strongHash) {
        touchedStrongHashes.add(strongHash);
      }
    } catch {
      // missing or unreadable path
    }
  }

  for (const h of touchedStrongHashes) {
    refreshDuplicateGrouping(h, libraryId);
  }

  return getObservedFileStateByPaths(filePaths, libraryId);
}

export interface ObservedFileState {
  currentPath: string;
  fileSize: number | null;
  mtimeMs: number | null;
  ctimeMs: number | null;
  quickFingerprint: string | null;
  strongHash: string | null;
  duplicateGroupId: string | null;
  lastSeenAt: string;
}

/**
 * After a metadata scan has called `observeFiles` on every folder with
 * `deferFolderTombstone: true`, run this once so `fs_objects` rows that truly
 * disappeared from disk are tombstoned. Deferring avoids marking a moved file’s
 * identity row deleted when the source folder is observed before the destination
 * folder (same inode, new path not yet indexed).
 */
export function finalizeObserveFilesTombstonesForScan(
  entriesByFolder: Map<string, string[]>,
  libraryId = DEFAULT_LIBRARY_ID,
): void {
  for (const [folderPath, paths] of entriesByFolder.entries()) {
    markFolderFilesDeleted(folderPath, new Set(paths), libraryId);
  }
}

export async function observeFiles(
  filePaths: string[],
  folderPath: string,
  libraryId = DEFAULT_LIBRARY_ID,
  onProgress?: (processed: number, total: number) => void,
  isCancelled?: () => boolean,
  onPathMove?: (previousPath: string, newPath: string) => void,
  /** When true, skip per-folder tombstoning; call `finalizeObserveFilesTombstonesForScan` after all folders. */
  deferFolderTombstone = false,
): Promise<void> {
  if (filePaths.length === 0) {
    if (!deferFolderTombstone) {
      markFolderFilesDeleted(folderPath, new Set<string>(), libraryId);
    }
    onProgress?.(0, 0);
    return;
  }

  // Index one file at a time so the progress count moves through hashing, which is the slow part.
  // Reporting only after a folder's stat pass left the bar at 0 while strong hashes ran.
  const db = getDesktopDatabase();
  const p = getFsObjectPersistence(db);
  const activeSeenPaths = new Set<string>();
  const touchedStrongHashes = new Set<string>();
  const recentTombstoneThreshold = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
  let indexed = 0;
  let sawFile = false;
  for (const absolutePath of filePaths) {
    if (isCancelled?.()) break;
    try {
      const stats = await readFileStats(absolutePath);
      if (stats.isFile) {
        sawFile = true;
        const item: ObservedFile = {
          absolutePath,
          stats,
          quickFingerprint: `${stats.size}:${Math.trunc(stats.mtimeMs)}`,
        };
        activeSeenPaths.add(absolutePath);
        const strongHash = await persistObservedFileIntoFsObjects({
          libraryId,
          item,
          persistence: p,
          recentTombstoneThreshold,
          onPathMove,
        });
        if (strongHash) touchedStrongHashes.add(strongHash);
      }
    } catch {
      // Best-effort identity indexing, skip files that disappear during scan.
    }
    indexed += 1;
    onProgress?.(indexed, filePaths.length);
    if (indexed % 4 === 0) {
      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });
    }
  }

  if (!sawFile) {
    if (!isCancelled?.() && !deferFolderTombstone) {
      markFolderFilesDeleted(folderPath, new Set<string>(), libraryId);
    }
    return;
  }

  for (const strongHash of touchedStrongHashes) {
    refreshDuplicateGrouping(strongHash, libraryId);
  }

  if (!isCancelled?.() && !deferFolderTombstone) {
    markFolderFilesDeleted(folderPath, activeSeenPaths, libraryId);
  }
  // console.log(`[observeFiles][${ts()}] END`);
}

export function getObservedFileStateByPaths(
  filePaths: string[],
  libraryId = DEFAULT_LIBRARY_ID,
): Record<string, ObservedFileState> {
  if (filePaths.length === 0) {
    return {};
  }

  const db = getDesktopDatabase();
  const sql = `SELECT
         current_path,
         file_size,
         mtime_ms,
         ctime_ms,
         quick_fingerprint,
         strong_hash,
         duplicate_group_id,
         last_seen_at
       FROM fs_objects
       WHERE library_id = ?
         AND deleted_at IS NULL
         AND current_path IN (`;

  type Row = {
    current_path: string;
    file_size: number | null;
    mtime_ms: number | null;
    ctime_ms: number | null;
    quick_fingerprint: string | null;
    strong_hash: string | null;
    duplicate_group_id: string | null;
    last_seen_at: string;
  };

  const acc: Record<string, ObservedFileState> = {};

  for (let i = 0; i < filePaths.length; i += OBSERVED_PATHS_QUERY_CHUNK) {
    const chunk = filePaths.slice(i, i + OBSERVED_PATHS_QUERY_CHUNK);
    const placeholders = chunk.map(() => "?").join(", ");
    const rows = db.prepare(sql + placeholders + `)`).all(libraryId, ...chunk) as Row[];

    for (const row of rows) {
      acc[row.current_path] = {
        currentPath: row.current_path,
        fileSize: row.file_size,
        mtimeMs: row.mtime_ms,
        ctimeMs: row.ctime_ms,
        quickFingerprint: row.quick_fingerprint,
        strongHash: row.strong_hash,
        duplicateGroupId: row.duplicate_group_id,
        lastSeenAt: row.last_seen_at,
      };
    }
  }

  return acc;
}

function pickResurrectCandidate(
  candidates: Array<{ id: string; strong_hash: string | null }>,
  strongHash: string | null,
): { id: string } | null {
  if (candidates.length === 0) {
    return null;
  }
  if (candidates.length === 1) {
    return { id: candidates[0].id };
  }
  if (!strongHash) {
    return null;
  }
  const withSameStrongHash = candidates.find((candidate) => candidate.strong_hash === strongHash);
  return withSameStrongHash ? { id: withSameStrongHash.id } : null;
}

export function refreshDuplicateGrouping(strongHash: string, libraryId: string): void {
  const db = getDesktopDatabase();
  const rows = db
    .prepare(
      `SELECT id
       FROM fs_objects
       WHERE library_id = ? AND strong_hash = ? AND deleted_at IS NULL`,
    )
    .all(libraryId, strongHash) as Array<{ id: string }>;

  if (rows.length < 2) {
    db.prepare(
      `UPDATE fs_objects
       SET duplicate_group_id = NULL
       WHERE library_id = ? AND strong_hash = ?`,
    ).run(libraryId, strongHash);
    return;
  }

  const duplicateGroupId = `dup:${strongHash}`;
  db.prepare(
    `UPDATE fs_objects
     SET duplicate_group_id = ?
     WHERE library_id = ? AND strong_hash = ? AND deleted_at IS NULL`,
  ).run(duplicateGroupId, libraryId, strongHash);
}

function markFolderFilesDeleted(
  folderPath: string,
  observedPaths: Set<string>,
  libraryId: string,
): void {
  const db = getDesktopDatabase();
  const folderPrefix = folderPath.endsWith(path.sep) ? folderPath : `${folderPath}${path.sep}`;
  const candidates = db
    .prepare(
      `SELECT id, current_path
       FROM fs_objects
       WHERE library_id = ? AND deleted_at IS NULL
         AND (current_path = ? OR instr(current_path, ?) = 1)`,
    )
    .all(libraryId, folderPath, folderPrefix) as Array<{ id: string; current_path: string }>;

  if (candidates.length === 0) {
    return;
  }

  const toDelete = candidates.filter(
    (row) => path.dirname(row.current_path) === folderPath && !observedPaths.has(row.current_path),
  );
  if (toDelete.length === 0) {
    return;
  }

  const now = new Date().toISOString();
  const markDeleted = db.prepare(
    `UPDATE fs_objects
     SET deleted_at = ?, updated_at = ?
     WHERE id = ?`,
  );
  const tx = db.transaction((rows: Array<{ id: string }>) => {
    for (const row of rows) {
      markDeleted.run(now, now, row.id);
    }
  });
  tx(toDelete);
}

function propagatePathChange(
  oldPath: string,
  newPath: string,
  libraryId: string,
): void {
  const isInUse = getDesktopDatabase()
    .prepare(
      `SELECT 1 FROM media_items WHERE library_id = ? AND source_path = ?
       UNION ALL SELECT 1 FROM media_item_sources WHERE library_id = ? AND source_path = ?`,
    )
    .get(libraryId, newPath, libraryId, newPath);
  // Another photo had this name. `applyNameChanges` and `restoreMovedPhoto` then decide by the content.
  if (isInUse) return;
  const result = updateSourcePath({ oldPath, newPath, libraryId });

  if (result) {
    const db = getDesktopDatabase();
    if (result.wasPrimary) {
      const newBasename = path.basename(newPath);
      db.prepare(
        `UPDATE media_items
         SET source_path = ?, filename = ?, updated_at = ?
         WHERE id = ? AND library_id = ?`,
      ).run(newPath, newBasename, new Date().toISOString(), result.mediaItemId, libraryId);
    }
    console.log(
      `[file-identity] path change propagated: ${oldPath} -> ${newPath} (mediaItemId=${result.mediaItemId})`,
    );
  }
}

async function maybeComputeStrongHash(
  absolutePath: string,
  fileSize: number,
): Promise<string | null> {
  const maxHashBytes = 128 * 1024 * 1024;
  if (fileSize > maxHashBytes) {
    return null;
  }

  return computeSha256(absolutePath);
}

/** Same as catalog strong hash rules — used by folder duplicate scan (files over 128 MiB return null). */
export async function computeStrongHashWithinSizeLimit(
  absolutePath: string,
  fileSize: number,
): Promise<string | null> {
  return maybeComputeStrongHash(absolutePath, fileSize);
}

export function contentHashByPaths(
  filePaths: readonly string[],
  libraryId = DEFAULT_LIBRARY_ID,
): Map<string, string | null> {
  const hashes = new Map<string, string | null>();
  if (filePaths.length === 0) return hashes;
  const db = getDesktopDatabase();
  const sql = `SELECT source_path, content_hash
       FROM media_items
       WHERE library_id = ?
         AND deleted_at IS NULL
         AND source_path IN (`;
  for (let i = 0; i < filePaths.length; i += OBSERVED_PATHS_QUERY_CHUNK) {
    const chunk = filePaths.slice(i, i + OBSERVED_PATHS_QUERY_CHUNK);
    const placeholders = chunk.map(() => "?").join(", ");
    const rows = db.prepare(sql + placeholders + `)`).all(libraryId, ...chunk) as Array<{
      source_path: string;
      content_hash: string | null;
    }>;
    for (const row of rows) hashes.set(row.source_path, row.content_hash);
  }
  return hashes;
}

/** Fingerprint a file with no size cap and store it on the identity row and the catalog row. */
export async function storeUncappedContentHash(
  absolutePath: string,
  libraryId = DEFAULT_LIBRARY_ID,
): Promise<string | null> {
  const hash = await computeSha256(absolutePath);
  if (!hash) return null;
  const now = new Date().toISOString();
  const db = getDesktopDatabase();
  db.prepare(
    `UPDATE fs_objects
     SET strong_hash = ?, updated_at = ?
     WHERE library_id = ? AND current_path = ? AND deleted_at IS NULL`,
  ).run(hash, now, libraryId, absolutePath);
  db.prepare(
    `UPDATE media_items
     SET content_hash = ?, checksum_sha256 = ?, updated_at = ?
     WHERE library_id = ? AND source_path = ? AND deleted_at IS NULL`,
  ).run(hash, hash, now, libraryId, absolutePath);
  refreshDuplicateGrouping(hash, libraryId);
  return hash;
}

async function computeSha256(absolutePath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const hash = createHash("sha256");
    const stream = createReadStream(absolutePath);
    stream.on("error", () => resolve(null));
    stream.on("data", (chunk: Buffer) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}
