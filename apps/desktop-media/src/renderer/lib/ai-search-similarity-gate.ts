import type { SemanticSearchSignalMode } from "@emk/media-store";

/**
 * Display filter for AI image search.
 *
 * - **hybrid** (default): hide only when both VLM and description are strictly below their floors.
 * - **vlm-only** / **description-only**: use that signal alone (for comparison tests).
 */
export function passesAiImageSearchSimilarityGate(
  item: { vlmSimilarity?: number; descriptionSimilarity?: number; speechSimilarity?: number; speechMatch?: "semantic" | "keyword" },
  vlmThreshold: number,
  descriptionThreshold: number,
  mode: SemanticSearchSignalMode = "hybrid",
): boolean {
  const vlm = item.vlmSimilarity;
  const desc = item.descriptionSimilarity;
  const speech = item.speechSimilarity;
  const speechOk =
    item.speechMatch === "keyword" ||
    (typeof speech === "number" && Number.isFinite(speech) && speech >= descriptionThreshold);
  const vlmOk = typeof vlm === "number" && Number.isFinite(vlm) && vlm >= vlmThreshold;
  const descOk =
    typeof desc === "number" && Number.isFinite(desc) && desc >= descriptionThreshold;
  if (mode === "hybrid") {
    return vlmOk || descOk || speechOk;
  }
  if (mode === "vlm-only") {
    return vlmOk;
  }
  return descOk || speechOk;
}
