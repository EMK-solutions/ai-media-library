// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import type { DatabaseStartupProgressEvent } from "../../shared/database-startup";
import { databaseStartupStageLabel } from "../../shared/database-startup";
import {
  __resetDatabaseStartupGateForTesting,
  publishDatabaseStartupProgress,
  useDatabaseStartupStatus,
} from "./database-startup-gate";
import { DatabaseStartupOverlay } from "./DatabaseStartupOverlay";

function status(stage: DatabaseStartupProgressEvent["stage"], error?: string): DatabaseStartupProgressEvent {
  return {
    stage,
    label: databaseStartupStageLabel(stage),
    ...(error ? { error } : {}),
  };
}

describe("DatabaseStartupOverlay", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    __resetDatabaseStartupGateForTesting();
  });

  it("shows a large loading state on the first stage", () => {
    render(<DatabaseStartupOverlay status={status("opening")} />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("heading", { name: "Loading database…" })).toBeInTheDocument();
    expect(screen.getByText("Opening database…")).toBeInTheDocument();
  });

  it("shows the failure instead of the spinner", () => {
    render(<DatabaseStartupOverlay status={status("failed", "disk full")} />);
    expect(screen.getByRole("heading", { name: "Could not open the database" })).toBeInTheDocument();
    expect(screen.getByText("disk full")).toBeInTheDocument();
    expect(screen.getByRole("status")).not.toHaveAttribute("aria-busy", "true");
  });

  it("hides once the database is ready", () => {
    render(<DatabaseStartupOverlay status={status("ready")} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });
});

describe("useDatabaseStartupStatus", () => {
  beforeEach(() => {
    __resetDatabaseStartupGateForTesting();
  });

  it("starts on opening and follows published stages", () => {
    const { result } = renderHook(() => useDatabaseStartupStatus());
    expect(result.current.stage).toBe("opening");
    act(() => {
      publishDatabaseStartupProgress({ stage: "migrations", label: "Applying database updates…" });
    });
    expect(result.current.stage).toBe("migrations");
  });
});
