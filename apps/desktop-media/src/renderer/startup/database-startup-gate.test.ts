import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseStartupProgressEvent } from "../../shared/database-startup";
import {
  __resetDatabaseStartupGateForTesting,
  bindDatabaseStartupProgress,
  getDatabaseStartupStatus,
  publishDatabaseStartupProgress,
  whenDatabaseReady,
} from "./database-startup-gate";

const opening: DatabaseStartupProgressEvent = {
  stage: "opening",
  label: "Opening database…",
};

describe("database startup gate", () => {
  beforeEach(() => {
    __resetDatabaseStartupGateForTesting();
  });

  it("stays pending through failure and resolves on ready", async () => {
    let resolved = false;
    const pending = whenDatabaseReady().then(() => {
      resolved = true;
    });
    publishDatabaseStartupProgress(opening);
    publishDatabaseStartupProgress({
      stage: "failed",
      label: "Could not open the database",
      error: "disk full",
    });
    await Promise.resolve();
    expect(resolved).toBe(false);
    expect(getDatabaseStartupStatus().error).toBe("disk full");

    publishDatabaseStartupProgress({ stage: "ready", label: "Database ready" });
    await pending;
    expect(resolved).toBe(true);
  });

  it("binds once and applies the current main-process status", async () => {
    const listeners: Array<(event: DatabaseStartupProgressEvent) => void> = [];
    const api = {
      onDatabaseStartupProgress: (listener: (event: DatabaseStartupProgressEvent) => void) => {
        listeners.push(listener);
        return () => undefined;
      },
      getDatabaseStartupStatus: vi.fn(async () => ({
        stage: "schema" as const,
        label: "Checking database schema…",
      })),
    };
    bindDatabaseStartupProgress(api);
    bindDatabaseStartupProgress(api);
    expect(listeners).toHaveLength(1);
    await vi.waitFor(() => {
      expect(getDatabaseStartupStatus().stage).toBe("schema");
    });
    listeners[0]?.({ stage: "ready", label: "Database ready" });
    await whenDatabaseReady();
    expect(getDatabaseStartupStatus().stage).toBe("ready");
  });
});
