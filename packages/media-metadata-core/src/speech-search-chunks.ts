import type { SpeechAnalysisSegment } from "./speech-analysis";

/** Spoken window or a future summary row for the speech search index. */
export interface SpeechSearchChunkDraft {
  part: "chunk" | "summary";
  chunkIndex: number;
  startMs: number | null;
  endMs: number | null;
  text: string;
}

const MAX_CHUNK_MS = 40_000;
const MAX_CHUNK_WORDS = 120;

export interface SpeechChunkSource {
  has_speech: boolean;
  text: string;
  segments: SpeechAnalysisSegment[];
  summary?: string | null;
}

/**
 * Groups timed speech into overlapping windows and keeps a summary as its own row.
 * A summary has no timestamp. Empty speech produces no spoken chunks.
 */
export function buildSpeechSearchChunks(source: SpeechChunkSource): SpeechSearchChunkDraft[] {
  const drafts: SpeechSearchChunkDraft[] = [];
  const summary = source.summary?.trim() ?? "";
  if (summary.length > 0) {
    drafts.push({ part: "summary", chunkIndex: 0, startMs: null, endMs: null, text: summary });
  }
  if (!source.has_speech) return drafts;

  const segments = source.segments.filter((segment) => segment.text.trim().length > 0);
  if (segments.length === 0) {
    const text = source.text.trim();
    if (text.length > 0) {
      drafts.push({ part: "chunk", chunkIndex: 0, startMs: 0, endMs: null, text });
    }
    return drafts;
  }

  let index = 0;
  let chunkIndex = 0;
  while (index < segments.length) {
    const start = index;
    let end = index;
    let words = 0;
    const startMs = segments[index]!.start_ms;
    while (end < segments.length) {
      const segment = segments[end]!;
      const nextWords = words + wordCount(segment.text);
      const span = segment.end_ms - startMs;
      if (end > start && (nextWords > MAX_CHUNK_WORDS || span > MAX_CHUNK_MS)) break;
      words = nextWords;
      end += 1;
      if (span >= MAX_CHUNK_MS || words >= MAX_CHUNK_WORDS) break;
    }
    if (end === start) end = start + 1;
    const group = segments.slice(start, end);
    const text = group.map((segment) => segment.text.trim()).filter((part) => part.length > 0).join(" ");
    if (text.length > 0) {
      drafts.push({
        part: "chunk",
        chunkIndex,
        startMs: group[0]!.start_ms,
        endMs: group[group.length - 1]!.end_ms,
        text,
      });
      chunkIndex += 1;
    }
    const overlapped = end - 1;
    index = overlapped > start ? overlapped : end;
    if (end >= segments.length) break;
  }
  return drafts;
}

function wordCount(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  return trimmed.split(/\s+/).length;
}
