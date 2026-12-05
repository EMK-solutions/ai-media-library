/** Status line under a settings capability that can use a downloaded model. */
export function modelLocalCopyStatusLine(modelLabel: string, hasLocalCopy: boolean): string {
  if (hasLocalCopy) return `${modelLabel} is on this computer.`;
  return `${modelLabel} is not downloaded yet. Play on the dashboard or the folder menu asks before the first download.`;
}
