import { describe, expect, it } from "vitest";
import { faceDetectionRunScopeFromMenu } from "./face-detection-run-scope";

describe("faceDetectionRunScopeFromMenu", () => {
  it("maps the three play-menu choices", () => {
    expect(faceDetectionRunScopeFromMenu("images")).toEqual({ includeImages: true, includeVideos: false });
    expect(faceDetectionRunScopeFromMenu("both")).toEqual({ includeImages: true, includeVideos: true });
    expect(faceDetectionRunScopeFromMenu("videos")).toEqual({ includeImages: false, includeVideos: true });
  });
});
