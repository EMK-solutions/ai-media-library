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
  return languages
    .slice(0, limit)
    .map((item) => `${speechLanguageLabel(item.code)} ${formatGroupedInt(item.count)}`)
    .join(", ");
}
