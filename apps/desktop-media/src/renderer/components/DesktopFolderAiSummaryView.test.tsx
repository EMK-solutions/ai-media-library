// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderAiSummaryStreamEvent } from "../../shared/ipc";
import { setFolderDashboardLayout } from "../actions/folder-dashboard-actions";
import { clearFolderAiSummaryMemorySnapshots } from "../lib/folder-ai-summary-snapshot-cache";
import { DesktopStoreProvider, useDesktopStoreApi, type DesktopStore } from "../stores/desktop-store";
import { DesktopFolderAiSummaryView } from "./DesktopFolderAiSummaryView";
import { pendingGeoCoverage, pendingOverview } from "./folder-ai-summary/summary-card-formatters";

const FOLDER = "C:\\Photos";
const partial: FolderAiPipelineCounts = { doneCount: 30, failedCount: 2, totalImages: 40, label: "partial" };

function coverage(recursive: boolean): FolderAiCoverageReport {
  return {
    folderPath: FOLDER,
    recursive,
    totalImages: 40,
    photo: partial,
    face: partial,
    semantic: partial,
    rotation: partial,
    speech: { doneCount: 0, failedCount: 0, totalImages: 0, label: "empty" },
    geo: {
      images: pendingGeoCoverage,
      videos: pendingGeoCoverage,
      locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
    },
  };
}

const overview = { ...pendingOverview, folderPath: FOLDER, totalImages: 40, totalVideos: 3 };
const getOverview = vi.fn(async () => ({
  selectedWithSubfolders: overview,
  selectedDirectOnly: overview,
  hasDirectSubfolders: true,
  subfolders: [],
}));
const startAiStream = vi.fn(async (_folderPath: string, jobId: string) => ({
  jobId,
  rows: [{ rowId: "singleFolder", folderPath: FOLDER, name: "Photos", recursive: true }],
}));

let sendRow: (event: FolderAiSummaryStreamEvent) => void = () => undefined;
const getFailedFiles = vi.fn(async () => []);

const api = {
  getFolderAiSummaryOverview: getOverview,
  getFolderTreeScanSummary: vi.fn(async () => ({ hasDirectSubfolders: true, quickScan: null })),
  getFolderAiCoverage: vi.fn(async (_folderPath: string, recursive: boolean) => coverage(recursive)),
  getFolderAiSummaryCache: vi.fn(async () => null),
  saveFolderAiSummaryCache: vi.fn(async (request: object) => ({
    ...request,
    computedAtMs: Date.now(),
    fingerprint: "other",
  })),
  startFolderAiSummaryStream: startAiStream,
  cancelFolderAiSummaryStream: vi.fn(async () => true),
  onFolderAiSummaryStreamProgress: vi.fn((listener: (event: FolderAiSummaryStreamEvent) => void) => {
    sendRow = listener;
    return () => undefined;
  }),
  getFolderAiFailedFiles: getFailedFiles,
};

let store: DesktopStore;

function StoreProbe(): null {
  store = useDesktopStoreApi();
  return null;
}

interface PageProps {
  open?: boolean;
  runPhoto?: () => Promise<void>;
  onBack?: () => void;
}

function Page({ open = true, runPhoto, onBack = () => undefined }: PageProps) {
  return (
    <DesktopStoreProvider>
      <StoreProbe />
      {open ? (
        <DesktopFolderAiSummaryView folderPath={FOLDER} onBackToPhotos={onBack} onRunPhotoPipeline={runPhoto} />
      ) : null}
    </DesktopStoreProvider>
  );
}

const layoutOnScreen = (): string | null | undefined =>
  document.querySelector("[data-dashboard-layout]")?.getAttribute("data-dashboard-layout");
const runButtons = (): Array<string | null> =>
  screen.getAllByRole("button", { name: /^Run / }).map((button) => button.getAttribute("aria-label"));
const switchTo = (layout: "compact" | "classic"): void => act(() => setFolderDashboardLayout(store, layout));

describe("DesktopFolderAiSummaryView layouts", () => {
  beforeEach(() => {
    clearFolderAiSummaryMemorySnapshots();
    vi.clearAllMocks();
    vi.stubGlobal("ResizeObserver", class {
      observe(): void {}
      disconnect(): void {}
    });
    Object.defineProperty(window, "desktopApi", { configurable: true, value: api });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the same cards and actions from the same data, without a second load", async () => {
    render(<Page />);
    await screen.findByRole("tab", { name: "Summary" });
    expect(layoutOnScreen()).toBe("compact");
    const headings = screen.getAllByRole("heading").map((heading) => heading.textContent);
    const actions = runButtons();
    expect(actions).toContain("Run face detection");

    switchTo("classic");
    expect(layoutOnScreen()).toBe("classic");
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(headings);
    expect(runButtons()).toEqual(actions);
    expect(getOverview).toHaveBeenCalledTimes(1);
  });

  it("keeps the open tab and its rows while the layout changes", async () => {
    render(<Page />);
    fireEvent.click(await screen.findByRole("tab", { name: "Subfolders" }));
    await screen.findByRole("table");

    switchTo("classic");
    expect(screen.getByRole("tab", { name: "Subfolders" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("table")).toBeInTheDocument();
    switchTo("compact");
    expect(screen.getByRole("tab", { name: "Subfolders" })).toHaveAttribute("aria-selected", "true");
    expect(startAiStream).toHaveBeenCalledTimes(1);
    expect(getOverview).toHaveBeenCalledTimes(1);
  });

  it("keeps a job that is starting", async () => {
    let finish: () => void = () => undefined;
    const runPhoto = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<Page runPhoto={runPhoto} />);
    const name = "Run Analysis and data extraction";
    fireEvent.click(await screen.findByRole("button", { name }));
    const waiting = /^Analysis and data extraction is /;
    expect(screen.getByRole("button", { name: waiting })).toBeDisabled();

    switchTo("classic");
    expect(screen.getByRole("button", { name: waiting })).toBeDisabled();
    await act(async () => finish());
    expect(screen.getByRole("button", { name })).toBeEnabled();
    expect(runPhoto).toHaveBeenCalledTimes(1);
  });

  it("opens again on the last tab only after the layout was changed", async () => {
    const { rerender } = render(<Page />);
    fireEvent.click(await screen.findByRole("tab", { name: "Subfolders" }));

    rerender(<Page open={false} />);
    rerender(<Page />);
    expect(await screen.findByRole("tab", { name: "Summary" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "Subfolders" }));
    rerender(<Page open={false} />);
    switchTo("classic");
    rerender(<Page />);
    expect(await screen.findByRole("tab", { name: "Subfolders" })).toHaveAttribute("aria-selected", "true");
    expect(layoutOnScreen()).toBe("classic");
  });

  it.each(["compact", "classic"] as const)("shows its actions once and no title in the page (%s)", async (layout) => {
    const onBack = vi.fn();
    render(<Page onBack={onBack} />);
    switchTo(layout);
    const refresh = screen.getByRole("button", { name: "Refresh" });
    expect(refresh).toBeDisabled();
    await screen.findByRole("tab", { name: "Summary" });
    expect(refresh).toBeEnabled();
    expect(screen.getByText("Updated just now")).toHaveAttribute("title", expect.stringContaining("Last calculated"));
    expect(screen.queryByText(FOLDER)).toBeNull();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.queryByRole("heading", { level: 2, name: /analysis/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Back to images" }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it.each(["compact", "classic"] as const)("keeps the bar for the tabs mounted while it is empty (%s)", async (layout) => {
    render(<Page />);
    switchTo(layout);
    const bar = document.querySelector("[data-summary-title-bar]");
    expect(bar).toBeEmptyDOMElement();
    await screen.findByRole("tab", { name: "Summary" });
    expect(document.querySelector("[data-summary-title-bar]")).toBe(bar);
    expect(bar).toContainElement(screen.getByRole("tab", { name: "Summary" }));
  });

  it.each(["compact", "classic"] as const)("names the failed list, and Refresh reloads that list (%s)", async (layout) => {
    render(<Page />);
    switchTo(layout);
    fireEvent.click(await screen.findByRole("tab", { name: "Subfolders" }));
    await screen.findByRole("table");
    const jobId = startAiStream.mock.calls[0]![1];
    act(() => sendRow({ kind: "row", jobId, rowId: "singleFolder", coverage: coverage(true) }));
    fireEvent.click(screen.getAllByRole("button", { name: "Open failed files list: 2" })[0]!);
    expect(screen.getByRole("heading", { level: 2, name: "Folder AI failed files" })).toBeInTheDocument();
    expect(screen.queryByRole("tab")).toBeNull();
    const refresh = screen.getByRole("button", { name: "Refresh" });
    await waitFor(() => expect(refresh).toBeEnabled());

    fireEvent.click(refresh);
    expect(refresh).toBeDisabled();
    await waitFor(() => expect(refresh).toBeEnabled());
    expect(getFailedFiles).toHaveBeenCalledTimes(2);
    expect(getOverview).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Back to summary" }));
    expect(screen.queryByRole("heading", { name: "Folder AI failed files" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Subfolders" })).toHaveAttribute("aria-selected", "true");
  });
});
