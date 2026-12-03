import { describe, expect, it } from "vitest";
import {
  DATABASE_STARTUP_STAGES,
  databaseStartupLogStage,
  databaseStartupStageLabel,
} from "./database-startup";

describe("databaseStartupStageLabel", () => {
  it("names every stage, including failure", () => {
    expect(databaseStartupStageLabel("opening")).toBe("Opening database…");
    expect(databaseStartupStageLabel("schema")).toBe("Checking database schema…");
    expect(databaseStartupStageLabel("migrations")).toBe("Applying database updates…");
    expect(databaseStartupStageLabel("reconcile")).toBe("Checking library tables…");
    expect(databaseStartupStageLabel("search-index")).toBe("Preparing search index…");
    expect(databaseStartupStageLabel("ready")).toBe("Database ready");
    expect(databaseStartupStageLabel("failed")).toBe("Could not open the database");
    expect(DATABASE_STARTUP_STAGES).toHaveLength(7);
  });
});

describe("databaseStartupLogStage", () => {
  it("records the file open as open", () => {
    expect(databaseStartupLogStage("opening")).toBe("open");
    expect(databaseStartupLogStage("search-index")).toBe("search-index");
    expect(databaseStartupLogStage("failed")).toBe("failed");
  });
});
