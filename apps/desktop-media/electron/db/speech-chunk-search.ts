import { randomUUID } from "node:crypto";
import path from "node:path";
import type { SpeechSearchChunkDraft } from "@emk/media-metadata-core";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { appendEventAndLocationPredicates } from "./media-item-sql-filters";
import type { SemanticFilters, SemanticSearchRow } from "./semantic-search";

export interface SpeechChunkHit extends SemanticSearchRow {
  snippet: string;
  startMs: number | null;
  /** keyword = exact transcript match with no chunk score. */
  speechMatch: "semantic" | "keyword";
}

const speechVectorCache = new Map<string, Float32Array>();

export function clearSpeechVectorCache(): void {
  speechVectorCache.clear();
}

export function getCachedSpeechVector(mediaItemId: string): Float32Array | undefined {
  return speechVectorCache.get(mediaItemId);
}

export function replaceSpeechChunkRows(
  mediaItemId: string,
  drafts: SpeechSearchChunkDraft[],
  vectors: number[][],
  modelVersion: string,
  libraryId = DEFAULT_LIBRARY_ID,
): void {
  const db = getDesktopDatabase();
  const now = new Date().toISOString();
  const replace = db.transaction(() => {
    db.prepare(
      `DELETE FROM media_speech_chunks WHERE library_id = ? AND media_item_id = ? AND model_version = ?`,
    ).run(libraryId, mediaItemId, modelVersion);
    const insert = db.prepare(
      `INSERT INTO media_speech_chunks (
         id, library_id, media_item_id, part, chunk_index, start_ms, end_ms, text,
         vector_json, model_version, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    drafts.forEach((draft, index) => {
      const vector = vectors[index];
      if (!vector) return;
      insert.run(
        randomUUID(),
        libraryId,
        mediaItemId,
        draft.part,
        draft.chunkIndex,
        draft.startMs,
        draft.endMs,
        draft.text,
        JSON.stringify(vector),
        modelVersion,
        now,
        now,
      );
    });
  });
  replace();
}

export async function searchSpeechChunks(
  queryVector: number[],
  filters: SemanticFilters,
  limit: number,
  modelVersion: string,
  libraryId = DEFAULT_LIBRARY_ID,
): Promise<SpeechChunkHit[]> {
  const db = getDesktopDatabase();
  const where = ["mi.library_id = ?", "mi.deleted_at IS NULL", "mi.media_kind = 'video'"];
  const args: unknown[] = [libraryId];
  appendEventAndLocationPredicates(where, args, "mi", filters);
  appendFolderAndPeople(where, args, filters, libraryId);

  const rows = db
    .prepare(
      `SELECT mi.id as media_item_id, mi.source_path, mi.filename, mi.city, mi.country,
              mi.people_detected, mi.age_min, mi.age_max, c.part, c.start_ms, c.text, c.vector_json
       FROM media_speech_chunks c
       INNER JOIN media_items mi ON mi.id = c.media_item_id
       WHERE ${where.join(" AND ")}
         AND c.library_id = ?
         AND c.model_version = ?`,
    )
    .all(...args, libraryId, modelVersion) as SpeechChunkSqlRow[];

  const filtered = filters.folderPath && !filters.recursive
    ? rows.filter((row) => path.dirname(row.source_path) === filters.folderPath)
    : rows;
  const best = new Map<string, SpeechChunkHit & { vector: Float32Array }>();
  const query = new Float32Array(queryVector);
  for (const row of filtered) {
    const parsed = parseVector(row.vector_json);
    if (!parsed || parsed.length !== queryVector.length) continue;
    const vector = new Float32Array(parsed);
    const score = cosineSimilarity(query, vector);
    const current = best.get(row.media_item_id);
    if (current && current.score >= score) continue;
    best.set(row.media_item_id, {
      mediaItemId: row.media_item_id,
      path: row.source_path,
      name: row.filename,
      score,
      city: row.city,
      country: row.country,
      peopleDetected: row.people_detected,
      ageMin: row.age_min,
      ageMax: row.age_max,
      snippet: row.text,
      startMs: row.part === "summary" ? null : row.start_ms,
      speechMatch: "semantic",
      vector,
    });
  }
  const ranked = [...best.values()].sort((a, b) => b.score - a.score).slice(0, Math.max(1, limit));
  speechVectorCache.clear();
  for (const hit of ranked) speechVectorCache.set(hit.mediaItemId, hit.vector);
  return ranked.map(({ vector: _vector, ...hit }) => hit);
}

function appendFolderAndPeople(
  where: string[],
  args: unknown[],
  filters: SemanticFilters,
  libraryId: string,
): void {
  if (filters.folderPath) {
    const sep = filters.folderPath.includes("/") ? "/" : "\\";
    const folderPrefix = filters.folderPath.endsWith(sep) ? filters.folderPath : filters.folderPath + sep;
    where.push("mi.source_path LIKE ? ESCAPE '~'");
    args.push(`${folderPrefix.replace(/[%_~]/g, "~$&")}%`);
  }
  if (!filters.personTagIds || filters.personTagIds.length === 0) return;
  const allowUnconfirmed = filters.includeUnconfirmedFaces === true;
  for (const tagId of filters.personTagIds) {
    if (allowUnconfirmed) {
      where.push(
        `(EXISTS (SELECT 1 FROM media_face_instances fi WHERE fi.media_item_id = mi.id AND fi.library_id = ? AND fi.tag_id = ?)
          OR EXISTS (SELECT 1 FROM media_item_person_suggestions ps WHERE ps.media_item_id = mi.id AND ps.library_id = ? AND ps.tag_id = ?))`,
      );
      args.push(libraryId, tagId, libraryId, tagId);
    } else {
      where.push(
        `EXISTS (SELECT 1 FROM media_face_instances fi WHERE fi.media_item_id = mi.id AND fi.library_id = ? AND fi.tag_id = ?)`,
      );
      args.push(libraryId, tagId);
    }
  }
}

interface SpeechChunkSqlRow {
  media_item_id: string;
  source_path: string;
  filename: string;
  city: string | null;
  country: string | null;
  people_detected: number | null;
  age_min: number | null;
  age_max: number | null;
  part: string;
  start_ms: number | null;
  text: string;
  vector_json: string;
}

function parseVector(value: string): number[] | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "number")) return null;
    return parsed;
  } catch {
    return null;
  }
}

function cosineSimilarity(query: Float32Array, vector: Float32Array): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < query.length; index += 1) {
    const a = query[index] ?? 0;
    const b = vector[index] ?? 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
