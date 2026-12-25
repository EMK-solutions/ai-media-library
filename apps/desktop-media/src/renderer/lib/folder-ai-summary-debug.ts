/** Set to `true` to log `[debug][folder-ai-summary]` lines in the renderer console. */
const DEBUG_FOLDER_AI_SUMMARY = false;

export function debugFolderAiSummary(message: string, details?: Record<string, unknown>): void {
  if (!DEBUG_FOLDER_AI_SUMMARY) return;
  console.log("[debug][folder-ai-summary]", message, details ?? {});
}
