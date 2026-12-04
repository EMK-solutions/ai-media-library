import { getDesktopDatabase } from "./client";
import { computePersonCentroid } from "./face-embeddings";

export interface CachedFace {
  faceId: string;
  mediaItemId: string;
  vector: number[];
}

export function parseEmbeddingVector(value: string): number[] | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "number")) return null;
    return parsed as number[];
  } catch {
    return null;
  }
}

/** Writes suggestion rows for one person from the shared untagged-face cache. */
export function writeSuggestionsForTag(
  tagId: string,
  faces: readonly CachedFace[],
  threshold: number,
  libraryId: string,
): number {
  const db = getDesktopDatabase();
  const centroidRow = db
    .prepare(`SELECT centroid_json FROM person_centroids WHERE tag_id = ? AND library_id = ?`)
    .get(tagId, libraryId) as { centroid_json: string } | undefined;
  let centroid =
    centroidRow && centroidRow.centroid_json ? parseEmbeddingVector(centroidRow.centroid_json) : null;
  if (!centroid) {
    centroid = computePersonCentroid(tagId, libraryId)?.centroid ?? null;
  }
  if (!centroid) {
    db.prepare(`DELETE FROM media_item_person_suggestions WHERE library_id = ? AND tag_id = ?`).run(
      libraryId,
      tagId,
    );
    return 0;
  }

  const bestByMedia = new Map<string, { similarity: number; faceId: string }>();
  let matchCount = 0;
  for (const face of faces) {
    if (face.vector.length !== centroid.length) continue;
    const similarity = cosineSimilarity(centroid, face.vector);
    if (similarity < threshold) continue;
    matchCount += 1;
    const current = bestByMedia.get(face.mediaItemId);
    if (!current || similarity > current.similarity) {
      bestByMedia.set(face.mediaItemId, { similarity, faceId: face.faceId });
    }
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM media_item_person_suggestions WHERE library_id = ? AND tag_id = ?`).run(
      libraryId,
      tagId,
    );
    if (bestByMedia.size === 0) return;
    const insert = db.prepare(
      `INSERT INTO media_item_person_suggestions
         (library_id, media_item_id, tag_id, best_similarity, exemplar_face_instance_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const [mediaItemId, entry] of bestByMedia) {
      insert.run(libraryId, mediaItemId, tagId, entry.similarity, entry.faceId, now);
    }
  });
  tx();
  db.prepare(
    `UPDATE person_centroids
     SET similar_untagged_face_count = ?,
         similar_counts_updated_at = ?
     WHERE tag_id = ? AND library_id = ?`,
  ).run(matchCount, now, tagId, libraryId);
  return bestByMedia.size;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
