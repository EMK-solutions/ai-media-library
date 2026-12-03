const PROGRESS_PATTERN = /progress\s*=\s*(\d{1,3})\s*%/gi;

/** Latest whisper-cli `progress = N%` value in a stderr fragment, or null. */
export function whisperProgressPercent(text: string): number | null {
  const matches = [...text.matchAll(PROGRESS_PATTERN)];
  const raw = matches.at(-1)?.[1];
  if (raw == null) return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, value));
}

/**
 * Splits a stderr buffer on newlines and returns the newest complete-line percent.
 * The caller keeps `pending` for a line that has not finished yet.
 */
export function takeWhisperProgress(buffer: string): { pending: string; percent: number | null } {
  const lines = buffer.split(/\r?\n/);
  const pending = lines.pop() ?? "";
  let percent: number | null = null;
  for (const line of lines) {
    const next = whisperProgressPercent(line);
    if (next != null) percent = next;
  }
  return { pending, percent };
}
