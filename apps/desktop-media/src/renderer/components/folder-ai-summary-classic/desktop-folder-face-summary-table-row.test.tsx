// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { FolderAiCoverageReport, FolderAiPipelineCounts } from "../../../shared/ipc";
import { FOLDER_FACE_SUMMARY_STREAM_ROW_IDS } from "../../../shared/ipc";
import { FaceSummaryRow } from "./desktop-folder-face-summary-table-row";

function pipeline(totalImages: number, doneCount: number): FolderAiPipelineCounts {
  return {
    doneCount,
    failedCount: 0,
    totalImages,
    label: totalImages > 0 && doneCount === totalImages ? "done" : "partial",
  };
}

function coverage(): FolderAiCoverageReport {
  const images = pipeline(17, 17);
  const videos = pipeline(0, 0);
  return {
    folderPath: "C:\\photos",
    recursive: false,
    totalImages: 17,
    photo: pipeline(0, 0),
    face: images,
    faceKinds: { images, videos, videosInScope: true },
    semantic: pipeline(0, 0),
    rotation: pipeline(0, 0),
    speech: pipeline(0, 0),
    geo: {
      images: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
    },
  };
}

const spec = {
  rowId: FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.singleFolder,
  folderPath: "C:\\photos",
  name: "",
  recursive: false,
};

describe("FaceSummaryRow", () => {
  afterEach(cleanup);

  it("shows media counts while face-detail cells are still calculating", () => {
    const { container } = render(
      <table>
        <tbody>
          <FaceSummaryRow rootFolderPath="C:\\photos" spec={spec} coverage={coverage()} summary={undefined} />
        </tbody>
      </table>,
    );
    expect(screen.getByText("17")).toBeInTheDocument();
    expect(container.querySelectorAll(".animate-spin")).toHaveLength(3);
  });
});
