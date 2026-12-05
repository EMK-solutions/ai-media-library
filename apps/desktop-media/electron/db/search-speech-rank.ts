/** Exact-word helpers for transcript search. Ranking stays language-agnostic. */

export function queryTokenInTranscript(query: string, transcript: string): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return false;
  const haystack = transcript.toLocaleLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

export function transcriptSnippet(text: string, query: string, radius = 80): string {
  const trimmed = text.trim();
  if (trimmed.length === 0) return "";
  const haystack = trimmed.toLocaleLowerCase();
  let at = -1;
  for (const token of queryTokens(query)) {
    const found = haystack.indexOf(token);
    if (found >= 0 && (at < 0 || found < at)) at = found;
  }
  if (at < 0) return trimmed.slice(0, radius * 2);
  const start = Math.max(0, at - radius);
  const end = Math.min(trimmed.length, at + radius);
  const slice = trimmed.slice(start, end).trim();
  return `${start > 0 ? "…" : ""}${slice}${end < trimmed.length ? "…" : ""}`;
}

/**
 * Vector order is the semantic ranking. An FTS hit moves earlier when its
 * keyword rank is better, and unseen FTS hits are appended.
 */
export interface SpeechDisplayHit {
  similarity?: number;
  snippet: string;
  startMs: number | null;
  match: "semantic" | "keyword";
}

/**
 * An exact transcript hit stays a keyword match even when the same video also has a
 * chunk score. The similarity floor hides low chunk scores, and that must not hide a word
 * that is actually in the transcript.
 */
export function resolveSpeechDisplay(
  query: string,
  semantic: SpeechDisplayHit | undefined,
  exactSnippet: string,
): SpeechDisplayHit {
  const timed =
    semantic && queryTokenInTranscript(query, semantic.snippet) ? semantic.startMs : null;
  return {
    similarity: semantic?.similarity,
    snippet: exactSnippet,
    startMs: timed,
    match: "keyword",
  };
}

export function mergeSpeechOrder(vectorIds: string[], ftsIds: string[]): string[] {
  const order = [...vectorIds];
  for (let index = 0; index < ftsIds.length; index += 1) {
    const id = ftsIds[index]!;
    const ftsRank = index + 1;
    const current = order.indexOf(id);
    if (current === -1) {
      order.push(id);
      continue;
    }
    if (ftsRank < current + 1) {
      order.splice(current, 1);
      order.splice(ftsRank - 1, 0, id);
    }
  }
  return order;
}

function queryTokens(query: string): string[] {
  return query
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 1);
}
