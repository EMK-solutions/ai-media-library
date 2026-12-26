// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import type { DatabaseStartupProgressEvent } from "../../shared/database-startup";
import { databaseStartupStageLabel } from "../../shared/database-startup";
import { installLibraryApi } from "../components/library-profiles/library-ui-test-helpers";
import { DesktopStoreProvider } from "../stores/desktop-store";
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

  it("shows the failed library instead of the spinner", () => {
    installLibraryApi();
    render(<DatabaseStartupOverlay status={status("failed", "disk full")} />, { wrapper: DesktopStoreProvider });
    expect(screen.getByRole("dialog", { name: "Could not open the library" })).toHaveAccessibleDescription("disk full");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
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
