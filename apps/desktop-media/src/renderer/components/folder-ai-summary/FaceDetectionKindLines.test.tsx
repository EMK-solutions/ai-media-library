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

    const images = screen.getByRole("group", { name: "Images" });
    const videos = screen.getByRole("group", { name: "Videos" });
    expect(images).toHaveTextContent("Images");
    expect(images).toHaveTextContent("Analyzed");
    expect(images).toHaveTextContent("4");
    expect(videos).toHaveTextContent("Videos");
    expect(videos).toHaveTextContent("To analyze");
    expect(videos).toHaveTextContent("3");
    expect(images).toHaveTextContent("Done");
    expect(videos).toHaveTextContent("Not started");
    expect(screen.getByRole("progressbar", { name: "Videos progress" })).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("With faces")).toBeVisible();
    expect(screen.getByText("With suggested matches")).toBeVisible();
    expect(screen.getByText("50% (2)")).toBeVisible();
  });

  it("shows the same with-faces lines for analyzed videos", () => {
    render(
      <FaceDetectionKindLines
        coverage={coverage({
          images: pipeline("done", 4, 4, { imagesWithFacesCount: 2 }),
          videos: pipeline("partial", 2, 4, {
            imagesWithFacesCount: 1,
            imagesWithTaggedFacesCount: 1,
            imagesWithSuggestedFacesCount: 0,
          }),
          videosInScope: true,
        })}
        videoFileCount={4}
      />,
    );

    const videos = screen.getByRole("group", { name: "Videos" });
    expect(videos).toHaveTextContent("With faces");
    expect(videos).toHaveTextContent("25% (1)");
    expect(videos).toHaveTextContent("With tagged faces");
    expect(videos).toHaveTextContent("With suggested matches");
  });

  it("hides with-faces lines when the card detail level is summary", () => {
    render(
      <FaceDetectionKindLines
        coverage={coverage({
          images: pipeline("done", 4, 4, { imagesWithFacesCount: 2 }),
          videos: pipeline("partial", 2, 4, { imagesWithFacesCount: 1 }),
          videosInScope: true,
        })}
        videoFileCount={4}
        detailLevel="summary"
      />,
    );

    expect(screen.queryByText("With faces")).toBeNull();
    expect(screen.getByRole("group", { name: "Images" })).toHaveTextContent("Analyzed");
    expect(screen.getByRole("group", { name: "Videos" })).toHaveTextContent("To analyze");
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

  it("keeps a partial video percent in the video column when images are finished", () => {
    render(
      <FaceDetectionKindLines
        coverage={coverage({
          images: pipeline("done", 10, 10),
          videos: pipeline("partial", 1, 4),
          videosInScope: true,
        })}
        videoFileCount={4}
      />,
    );

    const videos = screen.getByRole("group", { name: "Videos" });
    expect(videos).toHaveTextContent("25%");
    expect(screen.getByRole("group", { name: "Videos" })).toHaveTextContent("To analyze");
    expect(screen.getByRole("group", { name: "Images" })).not.toHaveTextContent("25%");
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
    expect(screen.getByTitle("Not started")).toBeVisible();
    expect(screen.getByRole("button", { name: "Run face detection for this folder and sub-folders" })).toBeVisible();
  });

  it("places an image failed count on the image row, not in the video status", () => {
    const report = coverage({
      images: pipeline("done", 3, 4, { failedCount: 1 }),
      videos: pipeline("not_done", 0, 2),
      videosInScope: true,
    });
    render(<FaceDetectionStatusStack coverage={report} videoFileCount={2} />);

    const failed = screen.getByText("1 failed");
    const videos = screen.getByRole("group", { name: "Videos" });
    expect(screen.getByRole("group", { name: "Images" })).toContainElement(failed);
    expect(videos).toContainElement(screen.getByTitle("Not started"));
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
