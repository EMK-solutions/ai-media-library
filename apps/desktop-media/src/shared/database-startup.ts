export const DATABASE_STARTUP_STAGES = [
  "opening",
  "schema",
  "migrations",
  "reconcile",
  "search-index",
  "ready",
  "failed",
] as const;

export type DatabaseStartupStage = (typeof DATABASE_STARTUP_STAGES)[number];

export interface DatabaseStartupProgressEvent {
  stage: DatabaseStartupStage;
  label: string;
  error?: string;
}

export type DatabaseStartupStageListener = (
  stage: DatabaseStartupStage,
) => void | Promise<void>;

/** User-facing subtitle for each database startup stage. There is no byte progress. */
export function databaseStartupStageLabel(stage: DatabaseStartupStage): string {
  switch (stage) {
    case "opening":
      return "Opening database…";
    case "schema":
      return "Checking database schema…";
    case "migrations":
      return "Applying database updates…";
    case "reconcile":
      return "Checking library tables…";
    case "search-index":
      return "Preparing search index…";
    case "ready":
      return "Database ready";
    case "failed":
      return "Could not open the database";
    default: {
      const exhaustive: never = stage;
      return exhaustive;
    }
  }
}

/** Log name for startup timing lines. `opening` is the cold file open. */
export function databaseStartupLogStage(stage: DatabaseStartupStage): string {
  if (stage === "opening") return "open";
  return stage;
}
