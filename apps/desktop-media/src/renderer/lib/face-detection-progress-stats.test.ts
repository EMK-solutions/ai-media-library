import { describe, expect, it } from "vitest";
import { faceDetectionMediaBars } from "./face-detection-media-bars";
import {
  currentFileFramePercent,
  currentFileLineText,
  currentFileProgressPercent,
  faceDetectionFollowUpProgress,
  faceDetectionStatGroups,
  formatFaceDetectionStatsText,
} from "./face-detection-progress-stats";

const mixedDetails = {
  imageProcessed: 3,
  imageTotal: 8,
  videoProcessed: 1,
  videoTotal: 4,
  imagesWithFaces: 2,
  videosWithFaces: 0,
};

describe("faceDetectionStatGroups", () => {
  it("keeps image counts together and video counts together", () => {
    expect(faceDetectionStatGroups(mixedDetails)).toEqual({
      images: { processed: 3, total: 8, withFaces: 2 },
      videos: { processed: 1, total: 4, withFaces: 0 },
    });
    expect(formatFaceDetectionStatsText(mixedDetails, 4, 12)).toBe(
      "Processed: 3 / 8   |   with faces: 2   |   1 / 4   |   with faces: 0",
    );
  });

  it("omits an empty group and the pipe", () => {
    expect(
      faceDetectionStatGroups({
        imageProcessed: 3,
        imageTotal: 8,
        videoProcessed: 0,
        videoTotal: 0,
        imagesWithFaces: 2,
        videosWithFaces: 0,
      }),
    ).toEqual({
      images: { processed: 3, total: 8, withFaces: 2 },
      videos: null,
    });
    expect(
      formatFaceDetectionStatsText(
        { videoProcessed: 1, videoTotal: 4, videosWithFaces: 1, imageTotal: 0 },
        1,
        4,
      ),
    ).toBe("Processed: 1 / 4   |   with faces: 1");
  });
});

describe("faceDetectionMediaBars", () => {
  it("shows both bars only when images and videos are in scope", () => {
    expect(faceDetectionMediaBars(mixedDetails)).toEqual({
      imagePercent: 38,
      videoPercent: 25,
      imageLabel: "Images 3 / 8   |   with faces: 2   |   Skipped: 0",
      videoLabel: "Videos 1 / 4   |   with faces: 0",
    });
    expect(faceDetectionMediaBars({ imageProcessed: 0, imageTotal: 4, videoTotal: 0 })).toBeNull();
    expect(
      faceDetectionMediaBars({ ...mixedDetails, skipped: 3, failed: 1 })?.imageLabel,
    ).toBe("Images 3 / 8   |   with faces: 2   |   Skipped: 3   |   Failed: 1");
  });

  it("keeps a finished image bar full while videos have not started", () => {
    expect(
      faceDetectionMediaBars({
        imageProcessed: 8,
        imageTotal: 8,
        videoProcessed: 0,
        videoTotal: 4,
      })?.imagePercent,
    ).toBe(100);
  });
});

describe("formatFaceDetectionStatsText counting", () => {
  it("names the counting step instead of an unknown image total", () => {
    expect(formatFaceDetectionStatsText(null, 0, null)).toBe("Counting images and videos");
    expect(
      formatFaceDetectionStatsText({ countingFiles: true, countingLabel: "Scanning folders" }, 12, 0),
    ).toBe("Scanning folders");
    expect(
      formatFaceDetectionStatsText({ countingFiles: true, countingLabel: "Counting images and videos" }, 4, 20),
    ).toBe("Counting images and videos. Folders: 4 / 20");
  });
});

describe("currentFileFramePercent", () => {
  it("formats a video line from finished frames", () => {
    expect(currentFileFramePercent({ currentFileFrameProcessed: 0, currentFileFrameTotal: 5 })).toBe(0);
    expect(currentFileLineText("holiday.mp4", { currentFileFrameProcessed: 1, currentFileFrameTotal: 5 })).toBe(
      "holiday.mp4 (20%)",
    );
    expect(currentFileLineText("holiday.mp4", { currentFileFrameProcessed: 1, currentFileFrameTotal: 3 })).toBe(
      "holiday.mp4 (33%)",
    );
  });

  it("omits a percent when there is no frame total and clamps past the end", () => {
    expect(currentFileFramePercent({ currentFileFrameProcessed: 1, currentFileFrameTotal: 0 })).toBeNull();
    expect(currentFileFramePercent(null)).toBeNull();
    expect(currentFileLineText("photo.jpg", null)).toBe("photo.jpg");
    expect(currentFileLineText("holiday.mp4", { currentFileFrameProcessed: 9, currentFileFrameTotal: 4 })).toBe(
      "holiday.mp4 (100%)",
    );
  });

  it("appends a reported file percent and prefers sampled frames when both are present", () => {
    expect(currentFileProgressPercent({ currentFileProgressPercent: 40.2 })).toBe(40);
    expect(currentFileLineText("clip.mp4", { currentFileProgressPercent: 40 })).toBe("clip.mp4 (40%)");
    expect(currentFileLineText("clip.mp4", { currentFileProgressPercent: 0 })).toBe("clip.mp4 (0%)");
    expect(
      currentFileLineText("holiday.mp4", {
        currentFileFrameProcessed: 1,
        currentFileFrameTotal: 2,
        currentFileProgressPercent: 90,
      }),
    ).toBe("holiday.mp4 (50%)");
    expect(currentFileProgressPercent({ currentFileProgressPercent: Number.NaN })).toBeNull();
  });
});

describe("faceDetectionFollowUpProgress", () => {
  it("stays hidden until a titled follow-up has work", () => {
    expect(faceDetectionFollowUpProgress(null)).toBeNull();
    expect(faceDetectionFollowUpProgress({ followUpTitle: "Embedding remaining faces", followUpTotal: 0 })).toBeNull();
    expect(faceDetectionFollowUpProgress({ followUpProcessed: 1, followUpTotal: 4 })).toBeNull();
  });

  it("shows 0% immediately and clamps a count past the end", () => {
    expect(
      faceDetectionFollowUpProgress({
        followUpTitle: "Embedding remaining faces",
        followUpProcessed: 0,
        followUpTotal: 40,
      }),
    ).toEqual({ title: "Embedding remaining faces", percent: 0, processed: 0, total: 40 });
    expect(
      faceDetectionFollowUpProgress({
        followUpTitle: "Refreshing people suggestions",
        followUpProcessed: 2,
        followUpTotal: 15,
      }),
    ).toEqual({ title: "Refreshing people suggestions", percent: 13, processed: 2, total: 15 });
    expect(
      faceDetectionFollowUpProgress({
        followUpTitle: "Refreshing people suggestions",
        followUpProcessed: 20,
        followUpTotal: 15,
      })?.percent,
    ).toBe(100);
  });
});
