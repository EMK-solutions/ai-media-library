// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DEFAULT_THUMBNAIL_QUICK_FILTERS } from "@emk/media-metadata-core";
import {
  DEFAULT_PHOTO_ANALYSIS_SETTINGS,
  type FolderAiCoverageReport,
  type PhotoPendingFolderIconTint,
} from "../../shared/ipc";
import { DesktopStoreProvider } from "../stores/desktop-store";
import { DesktopFolderAiPipelineStrip } from "./DesktopFolderAiPipelineStrip";

type Counts = [done: number, failed: number, total: number];

function pipeline([doneCount, failedCount, totalImages]: Counts): FolderAiCoverageReport["photo"] {
  return { doneCount, failedCount, totalImages, label: "partial" };
}

const getFolderAiCoverage = vi.fn();
const onOpenFolderAiSummary = vi.fn();

function renderStrip(
  jobs: { semantic: Counts; face: Counts; photo: Counts } | null,
  imagesCount = 10,
  tint: PhotoPendingFolderIconTint = "amber",
): void {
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
    <DesktopStoreProvider
      initialState={{
        photoAnalysisSettings: { ...DEFAULT_PHOTO_ANALYSIS_SETTINGS, folderIconWhenPhotoAnalysisPending: tint },
      }}
    >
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

/** The tooltip is `name: value`, and only the name while the counts load. */
async function entry(name: string): Promise<HTMLElement> {
  await waitFor(() => expect(screen.getByRole("group")).toHaveAttribute("aria-busy", "false"));
  return screen.getByTitle(new RegExp(`^${name}: `));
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
    expect(search).toHaveTextContent("AI search index not started");
    expect(screen.getByText("not started")).toHaveClass("sr-only");
    expect(await entry(FACES)).toHaveAttribute("data-status", "inProgress");
    expect(await entry(FACES)).toHaveTextContent("60%");
    expect(await entry(ANALYSIS)).toHaveAttribute("data-status", "failed");
    expect(await entry(ANALYSIS)).toHaveTextContent("Image analysis all failed");
    expect(await entry(FACES)).toHaveAttribute("title", "Face detection: 60%");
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

  it.each(["red", "amber", "green"] as const)(
    "shows an empty circle for image analysis that was not started, with the setting %s",
    async (tint) => {
      renderStrip({ semantic: [10, 0, 10], face: [10, 0, 10], photo: [0, 0, 10] }, 10, tint);
      const analysis = await entry(ANALYSIS);
      expect(analysis).toHaveAttribute("data-status", "notStarted");
      expect(analysis).toHaveAttribute("title", "Analysis and data extraction: not started");
      expect(analysis.firstElementChild).toHaveClass("border-2", "border-muted-foreground");
    },
  );

  it("shows no jobs for a folder without photos, but keeps the counts and buttons", async () => {
    renderStrip({ semantic: [0, 0, 0], face: [0, 0, 0], photo: [0, 0, 0] }, 0);
    await waitFor(() => expect(screen.getByRole("group")).toHaveAttribute("aria-busy", "false"));
    expect(screen.queryByTitle(new RegExp(SEARCH))).not.toBeInTheDocument();
    expect(screen.getByTitle("2 videos")).toBeInTheDocument();
    expect(screen.getByTitle("0 photos")).toBeInTheDocument();
    expect(screen.getByText("videos")).toHaveClass("sr-only");
    fireEvent.click(screen.getByRole("button", { name: "Open folder analysis summary" }));
    expect(onOpenFolderAiSummary).toHaveBeenCalledWith("Library");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(getFolderAiCoverage).toHaveBeenCalledTimes(2));
  });

  it("shows the empty circle instead of a dash while a folder with photos has no counts", async () => {
    renderStrip({ semantic: [0, 0, 0], face: [0, 0, 0], photo: [0, 0, 0] });
    for (const name of [SEARCH, FACES, ANALYSIS]) {
      expect(await entry(name)).toHaveAttribute("data-status", "notStarted");
    }
    expect(screen.queryByText("—")).toBeNull();
  });

  it("says when the status cannot be read", async () => {
    renderStrip(null);
    expect(await screen.findByText("AI status unavailable")).toBeInTheDocument();
    expect(screen.queryByText("—")).toBeNull();
  });
});
