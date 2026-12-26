// @vitest-environment jsdom

import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DEFAULT_THUMBNAIL_QUICK_FILTERS } from "@emk/media-metadata-core";
import { FOLDER_STATUS_JOBS, type FolderStatusJobId } from "../../shared/folder-status";
import { DEFAULT_FOLDER_SCANNING_SETTINGS, type FolderAiPipelineCounts } from "../../shared/ipc";
import { setFolderStatusJob } from "../actions/folder-dashboard-actions";
import { DesktopStoreProvider, useDesktopStoreApi } from "../stores/desktop-store";
import { DesktopFolderAiPipelineStrip } from "./DesktopFolderAiPipelineStrip";

type Counts = [done: number, failed: number, total: number];
type JobCounts = Partial<Record<FolderStatusJobId, Counts>>;

interface StripOptions {
  imagesCount?: number;
  videosCount?: number;
  jobs?: FolderStatusJobId[];
  /** Files of finished jobs that the dashboard asks the user to look at. */
  issues?: Pick<FolderAiPipelineCounts, "issueCount" | "speechMissingSearchCount">;
}

const getFolderAiCoverage = vi.fn();
const onOpenFolderAiSummary = vi.fn();

function report(counts: JobCounts, issues: StripOptions["issues"]): unknown {
  const pipeline = (job: FolderStatusJobId): FolderAiPipelineCounts => {
    const [doneCount, failedCount, totalImages] = counts[job] ?? [0, 0, 0];
    return { doneCount, failedCount, totalImages, label: "partial", ...issues };
  };
  const [doneCount, , totalWithGps] = counts.geo ?? [0, 0, 0];
  return {
    semantic: pipeline("semantic"),
    face: pipeline("face"),
    photo: pipeline("photo"),
    rotation: pipeline("rotation"),
    speech: pipeline("speech"),
    geo: { locationDetails: { doneCount, totalWithGps } },
  };
}

function ToggleImageAnalysis(): ReactElement {
  const store = useDesktopStoreApi();
  return (
    <button type="button" onClick={() => setFolderStatusJob(store, "photo", false)}>
      Image analysis off
    </button>
  );
}

function renderStrip(
  counts: JobCounts | null,
  { imagesCount = 10, videosCount = 2, jobs = ["semantic", "face", "photo"], issues }: StripOptions = {},
): void {
  if (counts) getFolderAiCoverage.mockResolvedValue(report(counts, issues));
  else getFolderAiCoverage.mockRejectedValue(new Error("no database"));
  Object.defineProperty(window, "desktopApi", { configurable: true, value: { getFolderAiCoverage } });
  render(
    <DesktopStoreProvider
      initialState={{ folderScanningSettings: { ...DEFAULT_FOLDER_SCANNING_SETTINGS, folderStatusJobs: jobs } }}
    >
      <DesktopFolderAiPipelineStrip
        folderPath="Library"
        imagesCount={imagesCount}
        videosCount={videosCount}
        refreshKey="1"
        onOpenFolderAiSummary={onOpenFolderAiSummary}
        quickFilters={DEFAULT_THUMBNAIL_QUICK_FILTERS}
        setQuickFilters={vi.fn()}
      />
      <ToggleImageAnalysis />
    </DesktopStoreProvider>,
  );
}

/** The strip and its answers for two folders, which the test gives in its own order. */
function renderTwoFolders(): { open: (folderPath: string) => void; answer: (folderPath: string, value: unknown) => Promise<void> } {
  const answers = new Map<string, (value: unknown) => void>();
  getFolderAiCoverage.mockImplementation(
    (folderPath: string) => new Promise((resolve) => answers.set(folderPath, resolve)),
  );
  Object.defineProperty(window, "desktopApi", { configurable: true, value: { getFolderAiCoverage } });
  const strip = (folderPath: string): ReactElement => (
    <DesktopStoreProvider>
      <DesktopFolderAiPipelineStrip
        folderPath={folderPath}
        imagesCount={10}
        videosCount={0}
        refreshKey="1"
        onOpenFolderAiSummary={onOpenFolderAiSummary}
        quickFilters={DEFAULT_THUMBNAIL_QUICK_FILTERS}
        setQuickFilters={vi.fn()}
      />
    </DesktopStoreProvider>
  );
  const { rerender } = render(strip("First"));
  return {
    open: (folderPath) => rerender(strip(folderPath)),
    answer: (folderPath, value) => act(async () => answers.get(folderPath)?.(value)),
  };
}

function jobNames(): string[] {
  return Array.from(document.querySelectorAll("[data-status]")).map(
    (element) => element.getAttribute("title")?.split(":")[0] ?? "",
  );
}

async function waitForCounts(): Promise<void> {
  await waitFor(() => expect(screen.getByRole("group")).toHaveAttribute("aria-busy", "false"));
}

/** The tooltip is `name: value`, and only the name while the counts load. */
async function entry(name: string): Promise<HTMLElement> {
  await waitForCounts();
  return screen.getByTitle(new RegExp(`^${name}: `));
}

const SEARCH = "AI search index";
const FACES = "Face detection";
const ANALYSIS = "Image analysis";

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

  it("shows open image analysis as in progress, also when it is the only open job", async () => {
    renderStrip({ semantic: [10, 0, 10], face: [10, 0, 10], photo: [4, 0, 10] });
    const analysis = await entry(ANALYSIS);
    expect(analysis).toHaveAttribute("data-status", "inProgress");
    expect(analysis).toHaveAttribute("title", "Image analysis: 40%");
  });

  it("shows only the jobs that count toward the folder status", async () => {
    renderStrip({ semantic: [10, 0, 10], face: [10, 0, 10], photo: [4, 0, 10] }, { jobs: ["face"] });
    await entry(FACES);
    expect(jobNames()).toEqual([FACES]);
  });

  it("shows the other jobs when they are selected", async () => {
    renderStrip(
      { semantic: [10, 0, 10], face: [10, 0, 10], photo: [10, 0, 10], rotation: [5, 0, 10], speech: [2, 0, 2], geo: [1, 0, 4] },
      { jobs: [...FOLDER_STATUS_JOBS] },
    );
    expect(await entry("Rotation")).toHaveTextContent("50%");
    expect(await entry("Speech to text")).toHaveAttribute("data-status", "done");
    expect(await entry("Geo-location")).toHaveTextContent("25%");
    expect(jobNames()).toEqual([SEARCH, FACES, ANALYSIS, "Rotation", "Speech to text", "Geo-location"]);
  });

  it("calls a job done when only a review or a search index is left", async () => {
    renderStrip(
      { rotation: [10, 0, 10], speech: [2, 0, 2] },
      { jobs: ["rotation", "speech"], issues: { issueCount: 3, speechMissingSearchCount: 1 } },
    );
    expect(await entry("Rotation")).toHaveAttribute("data-status", "done");
    expect(await entry("Speech to text")).toHaveAttribute("data-status", "done");
  });

  it("follows a changed setting without reading the counts again", async () => {
    renderStrip({ semantic: [10, 0, 10], face: [10, 0, 10], photo: [4, 0, 10] });
    await entry(ANALYSIS);
    fireEvent.click(screen.getByRole("button", { name: "Image analysis off" }));
    expect(jobNames()).toEqual([SEARCH, FACES]);
    expect(getFolderAiCoverage).toHaveBeenCalledTimes(1);
  });

  it("shows the jobs for videos in a folder with only videos", async () => {
    renderStrip({ face: [1, 0, 2], speech: [0, 0, 2] }, { imagesCount: 0, jobs: [...FOLDER_STATUS_JOBS] });
    expect(await entry("Speech to text")).toHaveAttribute("data-status", "notStarted");
    expect(jobNames()).toEqual([FACES, "Speech to text"]);
  });

  it("keeps the counts and buttons when no job applies", async () => {
    renderStrip({}, { imagesCount: 0, jobs: ["semantic", "photo"] });
    await waitForCounts();
    expect(jobNames()).toEqual([]);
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

  it("drops the late answer for a folder that is no longer open", async () => {
    const first = report({ photo: [1, 0, 10] }, undefined);
    const second = report({ photo: [7, 0, 10] }, undefined);
    const { open, answer } = renderTwoFolders();
    open("Second");
    await answer("First", first);
    expect(screen.getByRole("group")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("10%")).toBeNull();
    await answer("Second", second);
    expect(await entry(ANALYSIS)).toHaveTextContent("70%");
  });

  it("keeps the counts of the open folder when the older answer comes last", async () => {
    const { open, answer } = renderTwoFolders();
    open("Second");
    await answer("Second", report({ photo: [7, 0, 10] }, undefined));
    await answer("First", report({ photo: [1, 0, 10] }, undefined));
    expect(await entry(ANALYSIS)).toHaveTextContent("70%");
  });

  it("says when the status cannot be read", async () => {
    renderStrip(null);
    expect(await screen.findByText("AI status unavailable")).toBeInTheDocument();
    expect(screen.queryByText("—")).toBeNull();
  });

  it("does not mention an unknown status when no job counts", async () => {
    renderStrip(null, { jobs: [] });
    await waitForCounts();
    expect(screen.queryByText("AI status unavailable")).toBeNull();
  });
});
