import { describe, expect, it } from "vitest";
import type { FolderAiPipelineCounts, FolderFaceKindCoverage } from "../../shared/ipc";
import {
  faceKindsNeedRun,
  hideImageFaceDetailColumns,
  resolveFaceKinds,
  showImageFaceDetails,
  videoFaceDashIsOff,
  worseFacePipeline,
} from "./face-kind-coverage";

function pipeline(
  label: FolderAiPipelineCounts["label"],
  doneCount: number,
  totalImages: number,
  failedCount = 0,
): FolderAiPipelineCounts {
  return { label, doneCount, failedCount, totalImages };
}

function kinds(
  images: FolderAiPipelineCounts,
  videos: FolderAiPipelineCounts,
  videosInScope = true,
): FolderFaceKindCoverage {
  return { images, videos, videosInScope };
}

describe("resolveFaceKinds", () => {
  it("treats a missing split as image coverage with videos out of scope", () => {
    const face = pipeline("done", 2, 2);
    expect(resolveFaceKinds({ face })).toEqual({
      images: face,
      videos: { doneCount: 0, failedCount: 0, totalImages: 0, label: "empty" },
      videosInScope: false,
    });
  });
});

describe("worseFacePipeline", () => {
  it("uses not-done when images are finished and videos are untouched", () => {
    const videos = pipeline("not_done", 0, 4);
    expect(
      worseFacePipeline(kinds(pipeline("done", 10, 10), videos)),
    ).toBe(videos);
  });

  it("uses the lower partial ratio when both kinds are incomplete", () => {
    const images = pipeline("partial", 9, 10);
    const videos = pipeline("partial", 1, 10);
    expect(worseFacePipeline(kinds(images, videos))).toBe(videos);
  });

  it("ignores videos that are out of scope", () => {
    const images = pipeline("done", 4, 4);
    expect(
      worseFacePipeline(kinds(images, pipeline("not_done", 0, 8), false)),
    ).toBe(images);
  });

  it("stays empty when neither kind has files", () => {
    expect(worseFacePipeline(kinds(pipeline("empty", 0, 0), pipeline("empty", 0, 0))).label).toBe("empty");
  });
});

describe("face kind dash rules", () => {
  it("hides image face details when there are no images or detection has not started", () => {
    expect(showImageFaceDetails(pipeline("empty", 0, 0))).toBe(false);
    expect(showImageFaceDetails(pipeline("not_done", 0, 5))).toBe(false);
    expect(showImageFaceDetails(pipeline("partial", 1, 5))).toBe(true);
  });

  it("keeps image face columns when only videos are unfinished", () => {
    expect(hideImageFaceDetailColumns(pipeline("done", 4, 4))).toBe(false);
    expect(hideImageFaceDetailColumns(pipeline("not_done", 0, 4))).toBe(true);
    expect(hideImageFaceDetailColumns(pipeline("empty", 0, 0))).toBe(false);
  });

  it("marks the video dash as turned off only when the folder has videos outside scope", () => {
    const images = pipeline("done", 1, 1);
    expect(videoFaceDashIsOff(kinds(images, pipeline("empty", 0, 0), false), 3)).toBe(true);
    expect(videoFaceDashIsOff(kinds(images, pipeline("empty", 0, 0), false), 0)).toBe(false);
    expect(videoFaceDashIsOff(kinds(images, pipeline("empty", 0, 0), true), 3)).toBe(false);
  });

  it("does not ask to run when the only gap is videos that are out of scope", () => {
    const images = pipeline("done", 2, 2);
    const videos = pipeline("not_done", 0, 5);
    expect(faceKindsNeedRun(kinds(images, videos, false))).toBe(false);
    expect(faceKindsNeedRun(kinds(images, videos, true))).toBe(true);
    expect(faceKindsNeedRun(kinds(pipeline("not_done", 0, 2), pipeline("empty", 0, 0), false))).toBe(true);
  });
});
