// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import type { JobWorkStatus } from "../../shared/folder-status";
import { FolderStatusMark } from "./FolderStatusMark";

interface MarkOptions {
  running?: boolean;
  status: JobWorkStatus | null;
  unavailable?: boolean;
  hasJobs?: boolean;
}

function renderMark(options: MarkOptions): HTMLElement {
  const { container } = render(
    <FolderStatusMark
      running={options.running ?? false}
      status={options.status}
      unavailable={options.unavailable ?? false}
      hasJobs={options.hasJobs ?? true}
      title="Status"
    />,
  );
  return container.querySelector<HTMLElement>("span")!;
}

function shape(status: JobWorkStatus): string {
  const markup = renderMark({ status }).querySelector("svg")!.innerHTML;
  cleanup();
  return markup;
}

describe("FolderStatusMark", () => {
  afterEach(cleanup);

  it.each<[string, JobWorkStatus | null, boolean, string, string]>([
    ["running", "inProgress", true, "lucide-loader-circle", "text-primary"],
    ["loading", null, false, "lucide-loader-circle", "text-muted-foreground"],
    ["notStarted", "notStarted", false, "lucide-square", "text-muted-foreground"],
    ["inProgress", "inProgress", false, "lucide-square-minus", "text-primary"],
    ["done", "done", false, "lucide-square-check", "text-success"],
    ["failed", "failed", false, "lucide-square-x", "text-destructive"],
    ["empty", "empty", false, "lucide-square", "text-muted-foreground"],
  ])("shows %s", (state, status, running, icon, color) => {
    const mark = renderMark({ status, running });
    expect(mark).toHaveAttribute("data-folder-status", state);
    expect(mark).toHaveAttribute("title", "Status");
    expect(mark.querySelector("svg")).toHaveClass(icon, color);
    expect(mark.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("has four shapes for not started, in progress, done and failed", () => {
    expect(new Set((["notStarted", "inProgress", "done", "failed"] as const).map(shape)).size).toBe(4);
  });

  it("draws a thinner square for a folder without scanned files", () => {
    expect(renderMark({ status: "empty" }).querySelector("svg")).toHaveAttribute("stroke-width", "1.6");
    cleanup();
    expect(renderMark({ status: "notStarted" }).querySelector("svg")).toHaveAttribute("stroke-width", "2.1");
  });

  it("draws nothing but keeps the title when the counts could not be read", () => {
    const mark = renderMark({ status: null, unavailable: true });
    expect(mark).toBeEmptyDOMElement();
    expect(mark).toHaveClass("size-4");
    expect(mark).toHaveAttribute("title", "Status");
    expect(mark).toHaveAttribute("data-folder-status", "unavailable");
    cleanup();
    expect(renderMark({ status: "done", unavailable: true })).toHaveAttribute("data-folder-status", "done");
  });

  it("draws nothing without selected jobs but keeps its place, and shows a running job", () => {
    const mark = renderMark({ status: "empty", hasJobs: false });
    expect(mark).toBeEmptyDOMElement();
    expect(mark).toHaveClass("size-4");
    expect(mark).not.toHaveAttribute("data-folder-status");
    cleanup();
    expect(renderMark({ status: "empty", hasJobs: false, running: true }).querySelector("svg")).toHaveClass("animate-spin");
  });
});
