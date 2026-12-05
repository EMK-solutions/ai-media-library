import type { SemanticSearchSignalMode } from "@emk/media-store";

export type SearchMediaKind = "all" | "image" | "video";

export function normalizeSearchMediaKind(value: unknown): SearchMediaKind {
  if (value === "image" || value === "video" || value === "all") return value;
  return "all";
}

/** Which rank lists a search is allowed to build. */
export function searchListsForKind(
  kind: SearchMediaKind,
  signalMode: SemanticSearchSignalMode,
): { vision: boolean; description: boolean; speech: boolean } {
  if (kind === "video") return { vision: false, description: false, speech: true };
  if (kind === "image") {
    return {
      vision: signalMode !== "description-only",
      description: signalMode !== "vlm-only",
      speech: false,
    };
  }
  return {
    vision: signalMode !== "description-only",
    description: signalMode !== "vlm-only",
    speech: signalMode !== "vlm-only",
  };
}

/** Prefer a multilingual description score when both models have a row. */
export function mergeDescriptionRows<T extends { mediaItemId: string; score: number }>(
  legacy: T[],
  multilingual: T[],
): T[] {
  const byId = new Map<string, T>();
  for (const row of legacy) byId.set(row.mediaItemId, row);
  for (const row of multilingual) byId.set(row.mediaItemId, row);
  return [...byId.values()].sort((a, b) => b.score - a.score);
}
