// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderFaceKindCoverage } from "../../../shared/ipc";
import { DesktopStoreProvider, useDesktopStore } from "../../stores/desktop-store";
import { FaceDetectionSummaryCard } from "./FaceDetectionSummaryCard";

function pipeline(
  label: FolderAiPipelineCounts["label"],
  doneCount: number,
  totalImages: number,
): FolderAiPipelineCounts {
  return { label, doneCount, failedCount: 0, totalImages };
}

function coverage(faceKinds: FolderFaceKindCoverage): FolderAiCoverageReport {
  return {
    folderPath: "C:\\photos",
    recursive: true,
    totalImages: faceKinds.images.totalImages,
    photo: pipeline("empty", 0, 0),
    face: pipeline("partial", faceKinds.images.doneCount, faceKinds.images.totalImages),
    faceKinds,
    semantic: pipeline("empty", 0, 0),
    rotation: pipeline("empty", 0, 0),
    speech: pipeline("empty", 0, 0),
    geo: {
      images: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
    },
  };
}

const kinds: FolderFaceKindCoverage = {
  images: pipeline("done", 4, 4),
  videos: pipeline("not_done", 0, 3),
  videosInScope: true,
};

function DetailProbe(): ReactElement {
  const level = useDesktopStore((state) => state.folderScanningSettings.summaryCardDetailLevelByCard.face ?? "summary");
  return <span data-testid="detail-level">{level}</span>;
}

function ModeProbe(): ReactElement {
  const mode = useDesktopStore((state) => state.folderScanningSettings.faceSummaryCardToneMode);
  return <span>{mode}</span>;
}

function renderCard(onInfoClick?: () => void): void {
  render(
    <DesktopStoreProvider>
      <FaceDetectionSummaryCard
        coverage={coverage(kinds)}
        videoFileCount={3}
        onInfoClick={onInfoClick}
        onRunFaceScope={vi.fn()}
      />
      <ModeProbe />
      <DetailProbe />
    </DesktopStoreProvider>,
  );
}

describe("FaceDetectionSummaryCard settings menu", () => {
  afterEach(cleanup);

  it("keeps Info at the menu icon size and checks only the selected card color", () => {
    const onInfoClick = vi.fn();
    renderCard(onInfoClick);

    fireEvent.click(screen.getByRole("button", { name: "Card settings" }));
    const info = screen.getByRole("menuitem", { name: "Info" });
    const balanced = screen.getByRole("menuitemradio", { name: "Balanced" });
    const worst = screen.getByRole("menuitemradio", { name: "Worst status" });
    expect(info.querySelector("svg")).toHaveAttribute("width", "25");
    expect(balanced.querySelector("svg")).toHaveAttribute("width", "16");
    expect(worst.querySelector("svg")).toBeNull();

    fireEvent.click(info);
    expect(onInfoClick).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("stores the chosen card color in app settings", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Card settings" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Left column" }));
    expect(screen.getByText("primary")).toBeInTheDocument();
  });

  it("toggles details from the title row without saving, and saves the default from the menu", () => {
    renderCard();
    expect(screen.queryByText("With faces")).toBeNull();
    expect(screen.getByTestId("detail-level")).toHaveTextContent("summary");
    const expand = screen.getByRole("button", { name: "Expand details" });
    expect(expand.querySelector("svg")).toHaveAttribute("width", "25");
    expect(screen.getByRole("heading", { name: "Face detection and recognition" }).parentElement).toContainElement(expand);

    fireEvent.click(expand);
    expect(screen.getByText("With faces")).toBeVisible();
    expect(screen.getByTestId("detail-level")).toHaveTextContent("summary");

    fireEvent.click(screen.getByRole("button", { name: "Card settings" }));
    const summary = screen.getByRole("menuitemradio", { name: "Summary" });
    const details = screen.getByRole("menuitemradio", { name: "Details" });
    expect(screen.getByText("Details level")).toBeVisible();
    expect(screen.getByText("Card status color")).toBeVisible();
    expect(summary).toHaveAttribute("aria-checked", "true");
    expect(summary.querySelector("svg")).toHaveAttribute("width", "16");
    expect(details).toHaveAttribute("aria-checked", "false");

    fireEvent.click(details);
    expect(screen.getByTestId("detail-level")).toHaveTextContent("details");
    expect(screen.getByText("With faces")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Collapse details" }));
    expect(screen.queryByText("With faces")).toBeNull();
    expect(screen.getByTestId("detail-level")).toHaveTextContent("details");
  });
});
