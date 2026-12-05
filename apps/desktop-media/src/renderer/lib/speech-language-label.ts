import type { SpeechDetectedLanguageCount } from "../../shared/ipc";
import { formatGroupedInt } from "./folder-ai-summary-formatters";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

/** English name for a whisper language code. Unknown codes stay as stored. */
export function speechLanguageLabel(code: string): string {
  const normalized = code.trim().toLowerCase();
  if (!normalized) return code;
  try {
    const label = languageNames.of(normalized);
    if (!label || label.toLowerCase() === normalized) return normalized;
    return label;
  } catch {
    return normalized;
  }
}

/** Top languages as `English 12, French 4`. */
export function formatTopSpeechLanguages(languages: SpeechDetectedLanguageCount[], limit = 3): string {
  return selectSpeechTopLanguages(languages, limit)
    .map((item) => `${speechLanguageLabel(item.code)} ${formatGroupedInt(item.count)}`)
    .join(", ");
}

/** Share under this, and under half the language above, is dropped with the tail after it. */
export const SPEECH_LANGUAGE_NOISE_SHARE = 0.1;

/**
 * Keep the leading languages. A language at 10% or more is always kept.
 * At least the first language is shown. The tail stops at the first language under 10%
 * that is also under half the language just above it. The cap does not drop a language at 10% or more.
 */
export function selectSpeechTopLanguages(
  languages: SpeechDetectedLanguageCount[],
  limit = 5,
): SpeechDetectedLanguageCount[] {
  const labeled = languages.reduce((sum, item) => sum + item.count, 0);
  if (labeled <= 0) return [];
  const kept: SpeechDetectedLanguageCount[] = [];
  for (const item of languages) {
    if (item.count <= 0) continue;
    const atLeastTenPercent = item.count >= labeled * SPEECH_LANGUAGE_NOISE_SHARE;
    if (kept.length === 0 || atLeastTenPercent) {
      kept.push(item);
      continue;
    }
    if (kept.length >= limit) break;
    const previous = kept[kept.length - 1];
    if (previous != null && item.count * 2 < previous.count) break;
    kept.push(item);
  }
  return kept;
}
