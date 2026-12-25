/**
 * Progress-counter formatting shared across the desktop-media background operations UI.
 *
 * Rules:
 * - Use apostrophe as thousand separator: 2000 => 2'000
 * - Use " / " with spaces for ratio counters: 2000 / 35040
 */

export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return "0";

  const truncated = Math.trunc(value);
  const sign = truncated < 0 ? "-" : "";
  const absStr = Math.abs(truncated).toString();
  return `${sign}${absStr.replace(/\B(?=(\d{3})+(?!\d))/g, "'")}`;
}

export function formatCountRatio(numerator: number, denominator: number): string {
  return `${formatCount(numerator)} / ${formatCount(denominator)}`;
}

/** About three characters on each side so each progress clause stays easy to scan. */
export const progressClauseSeparator = "   |   ";

export function joinProgressClauses(parts: readonly string[]): string {
  return parts.filter((part) => part.trim().length > 0).join(progressClauseSeparator);
}

const FAILED_CLAUSE_PREFIX = "Failed: ";

/** Clause for failed files, empty when there are none. The dock shows it in red. */
export function failedClause(count: number): string {
  return count > 0 ? `${FAILED_CLAUSE_PREFIX}${formatCount(count)}` : "";
}

export function isFailedClause(clause: string): boolean {
  return clause.startsWith(FAILED_CLAUSE_PREFIX);
}
