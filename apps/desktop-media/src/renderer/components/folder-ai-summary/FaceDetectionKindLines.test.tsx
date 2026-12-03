// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderFaceKindCoverage } from "../../../shared/ipc";
import { FaceDetectionKindLines } from "./FaceDetectionKindLines";
import { FaceDetectionStatusStack, FaceMediaCountStack } from "./FaceDetectionStatusStack";

function pipeline(
  label: FolderAiPipelineCounts["label"],
  doneCount: number,
  totalImages: number,
  extras: Partial<FolderAiPipelineCounts> = {},
): FolderAiPipelineCounts {
  return { label, doneCount, failedCount: 0, totalImages, ...extras };
}

function coverage(faceKinds: FolderFaceKindCoverage, speechTotal = 0): FolderAiCoverageReport {
  return {
    folderPath: "C:\\photos",
    recursive: true,
    totalImages: faceKinds.images.totalImages,
    photo: pipeline("empty", 0, 0),
    face: pipeline("partial", faceKinds.images.doneCount, faceKinds.images.totalImages + faceKinds.videos.totalImages),
    faceKinds,
    semantic: pipeline("empty", 0, 0),
    rotation: pipeline("empty", 0, 0),
    speech: pipeline("empty", 0, speechTotal),
    geo: {
      images: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
    },
  };
}

describe("FaceDetectionKindLines", () => {
  afterEach(cleanup);

  it("shows analyzed images and unprocessed videos without blending them", () => {
    render(
      <FaceDetectionKindLines
        coverage={coverage({
          images: pipeline("done", 4, 4, { imagesWithFacesCount: 2, imagesWithTaggedFacesCount: 1 }),
          videos: pipeline("not_done", 0, 3),
          videosInScope: true,
        })}
        videoFileCount={3}
      />,
    );

    expect(screen.getByText("Analyzed")).toBeVisible();
    expect(screen.getByText("4")).toBeVisible();
    expect(screen.getByText("To analyze")).toBeVisible();
    expect(screen.getByText("3")).toBeVisible();
    expect(screen.getByText("With faces")).toBeVisible();
    expect(screen.getByText("With suggested matches")).toBeVisible();
    expect(screen.getByText("50% (2)")).toBeVisible();
  });

  it("uses an em dash for images in a video-only folder and omits face counts", () => {
    render(
      <FaceDetectionKindLines
        coverage={coverage({
          images: pipeline("empty", 0, 0),
          videos: pipeline("not_done", 0, 2),
          videosInScope: true,
        })}
        videoFileCount={2}
      />,
    );

    expect(screen.getByText("—")).toBeVisible();
    expect(screen.queryByText("With faces")).toBeNull();
    expect(screen.queryByText("With tagged faces")).toBeNull();
    expect(screen.getByText("To analyze")).toBeVisible();
  });

  it("explains a video dash when detection is off and the folder has videos", () => {
    render(
      <FaceDetectionKindLines
        coverage={coverage({
          images: pipeline("done", 2, 2),
          videos: pipeline("empty", 0, 0),
          videosInScope: false,
        })}
        videoFileCount={5}
      />,
    );

    expect(screen.getByTitle("Face detection for videos is turned off")).toHaveTextContent("—");
    expect(screen.getByText("Analyzed")).toBeVisible();
    expect(screen.queryByText("To analyze")).toBeNull();
  });
});

describe("Face detection tab stacks", () => {
  afterEach(cleanup);

  it("splits counts and shows one play control when either in-scope kind is waiting", () => {
    const report = coverage({
      images: pipeline("done", 4, 4),
      videos: pipeline("not_done", 0, 3),
      videosInScope: true,
    });
    const onRun = (): void => undefined;
    render(
      <div>
        <FaceMediaCountStack coverage={report} videoFileCount={3} />
        <FaceDetectionStatusStack coverage={report} videoFileCount={3} showRunAction onRunPipeline={onRun} />
      </div>,
    );

    expect(screen.getByText("4")).toBeVisible();
    expect(screen.getByText("3")).toBeVisible();
    expect(screen.getByTitle("Done")).toBeVisible();
    expect(screen.getByTitle("Not done")).toBeVisible();
    expect(screen.getByRole("button", { name: "Run face detection for this folder and sub-folders" })).toBeVisible();
  });

  it("places an image failed count on the image row, not in the video status", () => {
    const report = coverage({
      images: pipeline("done", 3, 4, { failedCount: 1 }),
      videos: pipeline("not_done", 0, 2),
      videosInScope: true,
    });
    render(<FaceDetectionStatusStack coverage={report} videoFileCount={2} />);

    const failed = screen.getByText("Failed: 1");
    const videos = screen.getByRole("group", { name: "Videos" });
    expect(screen.getByRole("group", { name: "Images" })).toContainElement(failed);
    expect(videos).toContainElement(screen.getByTitle("Not done"));
    expect(videos).not.toContainElement(failed);
  });

  it("does not offer Play when the only videos are out of scope", () => {
    const report = coverage(
      {
        images: pipeline("done", 2, 2),
        videos: pipeline("not_done", 0, 5),
        videosInScope: false,
      },
      5,
    );
    render(
      <div>
        <FaceMediaCountStack coverage={report} videoFileCount={5} />
        <FaceDetectionStatusStack coverage={report} videoFileCount={5} showRunAction onRunPipeline={() => undefined} />
      </div>,
    );

    expect(screen.getAllByTitle("Face detection for videos is turned off").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Run face detection for this folder and sub-folders" })).toBeNull();
  });
});
