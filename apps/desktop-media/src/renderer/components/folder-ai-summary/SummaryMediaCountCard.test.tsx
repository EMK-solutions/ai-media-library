// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render as renderRtl, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import type { FolderScanFreshness, FolderTreeQuickScanResult } from "../../../shared/ipc";
import { DesktopStoreProvider, useDesktopStore } from "../../stores/desktop-store";
import { LastDataScanCard } from "./SummaryMediaCountCard";

function render(ui: ReactElement) {
  return renderRtl(<DesktopStoreProvider>{ui}</DesktopStoreProvider>);
}

function baseQuickScan(overrides: Partial<FolderTreeQuickScanResult> = {}): FolderTreeQuickScanResult {
  return {
    ultraFastScanMs: 0,
    normalScanMs: 0,
    normalTotalMs: 0,
    ultraChangedFolderCount: 0,
    ultraFoldersScanned: 10,
    ultraBaselineSeeded: true,
    treeFoldersWithDirectMediaOnDiskCount: 10,
    treeFoldersWithMetadataFolderScanCount: 10,
    oldestMetadataFolderScanAtAmongWalkedFolders: "2026-04-28T08:00:00.000Z",
    newFileCount: 0,
    modifiedFileCount: 0,
    deletedFileCount: 0,
    movedFileCount: 0,
    newOrModifiedFolderCount: 0,
    movedMatchModeUsed: "name-size",
    deletedSamplePaths: [],
    movedItems: [],
    newSamplePaths: [],
    modifiedSamplePaths: [],
    quickScanMediaFileCount: 0,
    fullScanMediaFileCount: 0,
    filesMissingFingerprintCount: 0,
    foldersWithMissingFingerprintCount: 0,
    ...overrides,
  };
}

function scanFreshness(overrides: Partial<FolderScanFreshness> = {}): FolderScanFreshness {
  return {
    lastMetadataScanCompletedAt: "2026-04-28T08:00:00.000Z",
    oldestFolderScanCompletedAt: "2026-04-28T08:00:00.000Z",
    oldestMetadataExtractedAt: "2026-04-01T10:00:00.000Z",
    lastMetadataExtractedAt: "2026-04-27T10:00:00.000Z",
    scannedCount: 2,
    unscannedCount: 0,
    totalMedia: 2,
    folderTreeQuickScan: baseQuickScan(),
    ...overrides,
  };
}

describe("LastDataScanCard", () => {
  afterEach(cleanup);

  it("uses neutral border while loading", () => {
    const { container } = render(
      <LastDataScanCard
        scanFreshness={scanFreshness({ folderTreeQuickScan: null })}
        dateFormat="DD.MM.YYYY"
        loading
      />,
    );

    expect(screen.getByRole("heading", { name: "Folder tree scan" })).toBeVisible();
    expect(container.querySelector("section")).toHaveClass("border-border");
  });

  it("shows files missing full scan when some files are not in a fully scanned folder", () => {
    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({
            ultraFoldersScanned: 50,
            treeFoldersWithDirectMediaOnDiskCount: 10,
            treeFoldersWithMetadataFolderScanCount: 7,
            quickScanMediaFileCount: 55,
            fullScanMediaFileCount: 40,
          }),
        })}
        dateFormat="DD.MM.YYYY"
      />,
    );

    expect(screen.getByText("Files missing full scan")).toBeVisible();
    expect(screen.getByText("15")).toBeVisible();
    expect(screen.getByText("40")).toBeVisible();
    expect(screen.getByText("files")).toBeVisible();
    expect(screen.queryByText("Folders")).toBeNull();
  });

  it("uses single-folder copy when the dashboard is not showing a folder tree", () => {
    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({
            ultraFoldersScanned: 1,
            treeFoldersWithDirectMediaOnDiskCount: 1,
            treeFoldersWithMetadataFolderScanCount: 1,
            quickScanMediaFileCount: 5,
            fullScanMediaFileCount: 5,
          }),
        })}
        dateFormat="DD.MM.YYYY"
        hasSubfolders={false}
      />,
    );

    expect(screen.getByRole("heading", { name: "Folder scan" })).toBeVisible();
    expect(screen.queryByText("Files analyzed (quick scan)")).toBeNull();
    expect(screen.getByText("Files")).toBeVisible();
    expect(screen.getByText("files").parentElement?.textContent).toBe("5files");
  });

  it("shows added/changed files line when quick scan reports new or modified files", () => {
    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({ newFileCount: 2, modifiedFileCount: 1 }),
        })}
        dateFormat="DD.MM.YYYY"
      />,
    );

    expect(screen.getByText("Files to add/update in database")).toBeVisible();
    expect(screen.getByText("3")).toBeVisible();
  });

  it("shows moved files line when count is non-zero", () => {
    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({ movedFileCount: 2 }),
        })}
        dateFormat="DD.MM.YYYY"
      />,
    );

    expect(screen.getByText("Moved files")).toBeVisible();
  });

  it("shows a spinner in the run action while a scan is pending", () => {
    const { container } = render(
      <LastDataScanCard
        scanFreshness={scanFreshness()}
        dateFormat="DD.MM.YYYY"
        actionPending
        onRunFolderScan={() => undefined}
      />,
    );

    expect(screen.getByRole("button", { name: "Run Folder tree scan" })).toBeDisabled();
    expect(container.querySelector(".animate-spin")).not.toBeNull();
  });

  it("always opens a scan menu and disables Catch up when nothing needs it", () => {
    const onRun = (): void => undefined;
    const { unmount } = render(
      <LastDataScanCard scanFreshness={scanFreshness()} dateFormat="DD.MM.YYYY" onRunFolderScan={onRun} />,
    );
    const play = screen.getByRole("button", { name: "Run Folder tree scan" });
    expect(play).toHaveAttribute("aria-haspopup", "menu");
    fireEvent.click(play);
    expect(screen.getByRole("menuitem", { name: /Catch up/ })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Re-read all files" })).toBeEnabled();
    unmount();

    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({
            treeFoldersWithDirectMediaOnDiskCount: 10,
            treeFoldersWithMetadataFolderScanCount: 4,
            quickScanMediaFileCount: 10,
            fullScanMediaFileCount: 4,
          }),
        })}
        dateFormat="DD.MM.YYYY"
        onRunFolderScan={onRun}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run Folder tree scan" }));
    expect(screen.getByRole("menuitem", { name: /Catch up/ })).toBeEnabled();
  });

  it("styles the outdated full-scan label in warning color when scan is amber", () => {
    const oldScan = new Date();
    oldScan.setDate(oldScan.getDate() - 45);

    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          oldestFolderScanCompletedAt: oldScan.toISOString(),
          folderTreeQuickScan: baseQuickScan({
            newFileCount: 0,
            modifiedFileCount: 0,
          }),
        })}
        dateFormat="DD.MM.YYYY"
        outdatedAfterDays={30}
      />,
    );

    const label = screen.getByText("Full scan older than 30 days");
    expect(label).toHaveClass("text-warning");
  });

  it("uses amber at 98% when 676 of 40545 files still need a scan and keeps Catch up available", () => {
    const recent = new Date().toISOString();
    const { container } = render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          oldestFolderScanCompletedAt: recent,
          folderTreeQuickScan: baseQuickScan({
            oldestMetadataFolderScanAtAmongWalkedFolders: recent,
            treeFoldersWithDirectMediaOnDiskCount: 100,
            treeFoldersWithMetadataFolderScanCount: 78,
            quickScanMediaFileCount: 40545,
            fullScanMediaFileCount: 39869,
            foldersWithMissingFingerprintCount: 0,
          }),
        })}
        dateFormat="DD.MM.YYYY"
        onRunFolderScan={() => undefined}
      />,
    );

    expect(container.textContent).toContain("98%");
    expect(container.querySelector("section")).toHaveClass("border-warning/70");
    expect(container.querySelector("section")).not.toHaveClass("border-destructive/70");
    expect(screen.getByText("Files missing full scan")).toBeVisible();
    expect(screen.getByText("676")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Run Folder tree scan" }));
    expect(screen.getByRole("menuitem", { name: /Catch up/ })).toBeEnabled();
  });

  it("is red when no file has been fully scanned", () => {
    const recent = new Date().toISOString();
    const { container } = render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          oldestFolderScanCompletedAt: recent,
          folderTreeQuickScan: baseQuickScan({
            oldestMetadataFolderScanAtAmongWalkedFolders: recent,
            quickScanMediaFileCount: 100,
            fullScanMediaFileCount: 0,
            treeFoldersWithDirectMediaOnDiskCount: 4,
            treeFoldersWithMetadataFolderScanCount: 0,
          }),
        })}
        dateFormat="DD.MM.YYYY"
      />,
    );

    expect(container.textContent).toContain("0%");
    expect(container.querySelector("section")).toHaveClass("border-destructive/70");
  });

  it("shows quick-scan folder coverage as 99% when pending file updates round to 100%", () => {
    const { container } = render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({
            treeFoldersWithDirectMediaOnDiskCount: 2489,
            treeFoldersWithMetadataFolderScanCount: 2489,
            quickScanMediaFileCount: 40545,
            fullScanMediaFileCount: 40545,
            newFileCount: 2,
            modifiedFileCount: 1,
          }),
        })}
        dateFormat="DD.MM.YYYY"
      />,
    );

    expect(container.textContent).toContain("99%");
    expect(container.textContent).not.toContain("100%");
  });

  it("counts folders that still have an unfingerprinted file as missing a full scan and enables Catch up", () => {
    const { container } = render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({
            quickScanMediaFileCount: 100,
            fullScanMediaFileCount: 100,
            filesMissingFingerprintCount: 2,
            foldersWithMissingFingerprintCount: 1,
          }),
        })}
        dateFormat="DD.MM.YYYY"
        onRunFolderScan={() => undefined}
      />,
    );

    expect(container.querySelector("section")).toHaveClass("border-warning/70");
    expect(container.querySelector("section")).not.toHaveClass("border-destructive/70");
    expect(container.textContent).toContain("98%");
    expect(screen.queryByText("Files missing fingerprint")).toBeNull();
    expect(screen.getByText("Files missing full scan")).toBeVisible();
    expect(screen.getByText("2")).toBeVisible();
    expect(screen.getByText("files").parentElement?.textContent).toBe("98files");
    fireEvent.click(screen.getByRole("button", { name: "Expand details" }));
    expect(screen.getAllByText("Folders")).toHaveLength(2);
    expect(screen.getByText("1")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Run Folder tree scan" }));
    expect(screen.getByRole("menuitem", { name: /Catch up/ })).toBeEnabled();
  });

  it("shows Files instead of a second folder count when every folder has a full scan", () => {
    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({
            quickScanMediaFileCount: 40,
            fullScanMediaFileCount: 40,
          }),
        })}
        dateFormat="DD.MM.YYYY"
      />,
    );

    expect(screen.queryByText("Files analyzed (quick scan)")).toBeNull();
    expect(screen.getByText("Files")).toBeVisible();
    expect(screen.getAllByText("40").length).toBeGreaterThan(0);
    expect(screen.getByText("files").parentElement?.textContent).toBe("40files");
    expect(screen.queryByText("Folders")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Expand details" }));
    expect(screen.getByText("Folders")).toBeVisible();
    expect(screen.getByText("10")).toBeVisible();
  });

  it("shows folder counts under file counts only while details are expanded", () => {
    render(
      <LastDataScanCard
        scanFreshness={scanFreshness({
          folderTreeQuickScan: baseQuickScan({
            treeFoldersWithDirectMediaOnDiskCount: 10,
            treeFoldersWithMetadataFolderScanCount: 7,
            quickScanMediaFileCount: 55,
            fullScanMediaFileCount: 40,
            filesMissingFingerprintCount: 2,
          }),
        })}
        dateFormat="DD.MM.YYYY"
      />,
    );

    expect(screen.queryByText("Folders")).toBeNull();
    const fileCaption = screen.getByText("files");
    expect(fileCaption.parentElement?.textContent).toBe("38files");

    fireEvent.click(screen.getByRole("button", { name: "Expand details" }));
    expect(screen.getAllByText("Folders")).toHaveLength(2);
    expect(screen.getByText("3")).toBeVisible();
    expect(screen.getByText("10")).toBeVisible();
    expect(screen.getByText("17")).toBeVisible();
    expect(screen.getByText("55")).toBeVisible();
    expect(fileCaption.parentElement?.textContent).toBe("38files");
  });

  it("saves details level from the menu and leaves the check on that choice after the title toggle", () => {
    function SavedLevel(): ReactElement {
      const level = useDesktopStore(
        (state) => state.folderScanningSettings.summaryCardDetailLevelByCard.folderScan ?? "summary",
      );
      return <span data-testid="saved-level">{level}</span>;
    }

    renderRtl(
      <DesktopStoreProvider>
        <LastDataScanCard scanFreshness={scanFreshness()} dateFormat="DD.MM.YYYY" onInfoClick={() => undefined} />
        <SavedLevel />
      </DesktopStoreProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Card settings" }));
    expect(screen.getByRole("menuitemradio", { name: "Summary" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Details" }));
    expect(screen.getByTestId("saved-level")).toHaveTextContent("details");

    fireEvent.click(screen.getByRole("button", { name: "Collapse details" }));
    expect(screen.getByTestId("saved-level")).toHaveTextContent("details");
    fireEvent.click(screen.getByRole("button", { name: "Card settings" }));
    expect(screen.getByRole("menuitemradio", { name: "Details" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemradio", { name: "Summary" })).toHaveAttribute("aria-checked", "false");
  });
});
