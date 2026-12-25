// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DEFAULT_THUMBNAIL_QUICK_FILTERS } from "@emk/media-metadata-core";
import type { FolderAiCoverageReport } from "../../shared/ipc";
import { DesktopStoreProvider } from "../stores/desktop-store";
import { DesktopFolderAiPipelineStrip } from "./DesktopFolderAiPipelineStrip";

type Counts = [done: number, failed: number, total: number];

function pipeline([doneCount, failedCount, totalImages]: Counts): FolderAiCoverageReport["photo"] {
  return { doneCount, failedCount, totalImages, label: "partial" };
}

const getFolderAiCoverage = vi.fn();
const onOpenFolderAiSummary = vi.fn();

function renderStrip(jobs: { semantic: Counts; face: Counts; photo: Counts } | null, imagesCount = 10): void {
  if (jobs) {
    getFolderAiCoverage.mockResolvedValue({
      semantic: pipeline(jobs.semantic),
      face: pipeline(jobs.face),
      photo: pipeline(jobs.photo),
    });
  } else {
    getFolderAiCoverage.mockRejectedValue(new Error("no database"));
  }
  Object.defineProperty(window, "desktopApi", { configurable: true, value: { getFolderAiCoverage } });
  render(
    <DesktopStoreProvider>
      <DesktopFolderAiPipelineStrip
        folderPath="Library"
        imagesCount={imagesCount}
        videosCount={2}
        refreshKey="1"
        onOpenFolderAiSummary={onOpenFolderAiSummary}
        quickFilters={DEFAULT_THUMBNAIL_QUICK_FILTERS}
        setQuickFilters={vi.fn()}
      />
    </DesktopStoreProvider>,
  );
}

async function entry(title: string): Promise<HTMLElement> {
  const element = screen.getByTitle(title);
  await waitFor(() => expect(screen.getByTitle(title)).not.toHaveAttribute("data-status", "loading"));
  return element.isConnected ? element : screen.getByTitle(title);
}

const SEARCH = "AI search index";
const FACES = "Face detection";
const ANALYSIS = "Analysis and data extraction";

describe("DesktopFolderAiPipelineStrip", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows a word or a percent for open work", async () => {
    renderStrip({ semantic: [0, 0, 10], face: [6, 0, 10], photo: [0, 10, 10] });
    const search = await entry(SEARCH);
    expect(search).toHaveAttribute("data-status", "notStarted");
    expect(search).toHaveTextContent("AI search index not started—");
    expect(screen.getByText("not started")).toHaveClass("sr-only");
    expect(screen.getByText("—")).toHaveAttribute("aria-hidden", "true");
    expect(await entry(FACES)).toHaveAttribute("data-status", "inProgress");
    expect(await entry(FACES)).toHaveTextContent("60%");
    expect(await entry(ANALYSIS)).toHaveAttribute("data-status", "failed");
    expect(await entry(ANALYSIS)).toHaveTextContent("Image analysis all failed");
    expect(document.querySelector("[data-failed-count]")).toBeNull();
  });

  it("keeps a finished job green and shows the failed files in red", async () => {
    renderStrip({ semantic: [7, 3, 10], face: [10, 0, 10], photo: [10, 0, 10] });
    const search = await entry(SEARCH);
    expect(search).toHaveAttribute("data-status", "done");
    expect(screen.getByText("3 failed")).toHaveClass("text-destructive");
    expect(await entry(FACES)).toHaveTextContent("Face detection done");
  });

  it("colors only the dot by the setting while image analysis is the only open job", async () => {
    renderStrip({ semantic: [10, 0, 10], face: [10, 0, 10], photo: [4, 0, 10] });
    const analysis = await entry(ANALYSIS);
    expect(analysis).toHaveAttribute("data-status", "attention");
    expect(analysis).toHaveTextContent("40%");
  });

  it("shows no jobs for a folder without photos, but keeps the counts and buttons", async () => {
    renderStrip({ semantic: [0, 0, 0], face: [0, 0, 0], photo: [0, 0, 0] }, 0);
    await waitFor(() => expect(screen.getByRole("group")).toHaveAttribute("aria-busy", "false"));
    expect(screen.queryByTitle(SEARCH)).not.toBeInTheDocument();
    expect(screen.getByTitle("2 videos")).toBeInTheDocument();
    expect(screen.getByTitle("0 photos")).toBeInTheDocument();
    expect(screen.getByText("videos")).toHaveClass("sr-only");
    fireEvent.click(screen.getByRole("button", { name: "Open folder analysis summary" }));
    expect(onOpenFolderAiSummary).toHaveBeenCalledWith("Library");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(getFolderAiCoverage).toHaveBeenCalledTimes(2));
  });

  it("says when the status cannot be read", async () => {
    renderStrip(null);
    expect(await screen.findByText("AI status unavailable")).toBeInTheDocument();
  });
});
