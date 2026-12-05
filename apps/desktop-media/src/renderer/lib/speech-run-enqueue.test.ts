import { describe, expect, it } from "vitest";
import { speechPlayNeedsDownloadConfirm, speechRunNeedsDownload } from "./speech-run-enqueue";

describe("speechRunNeedsDownload", () => {
  it("asks when the speech model is missing", () => {
    expect(speechRunNeedsDownload({ speechReady: false, textReady: true, indexForSearch: false })).toBe(true);
  });

  it("asks for the search model when embedding is on and that model is missing", () => {
    expect(speechRunNeedsDownload({ speechReady: true, textReady: false, indexForSearch: true })).toBe(true);
  });

  it("starts immediately when both models are present", () => {
    expect(speechRunNeedsDownload({ speechReady: true, textReady: true, indexForSearch: true })).toBe(false);
  });

  it("skips the search model when embedding is turned off", () => {
    expect(speechRunNeedsDownload({ speechReady: true, textReady: false, indexForSearch: false })).toBe(false);
  });
});

describe("speechPlayNeedsDownloadConfirm", () => {
  it("asks only before video speech is enabled and a model is missing", () => {
    expect(speechPlayNeedsDownloadConfirm(false, { speechReady: false, textReady: false })).toBe(true);
    expect(speechPlayNeedsDownloadConfirm(false, { speechReady: true, textReady: false })).toBe(true);
    expect(speechPlayNeedsDownloadConfirm(false, { speechReady: true, textReady: true })).toBe(false);
    expect(speechPlayNeedsDownloadConfirm(true, { speechReady: false, textReady: false })).toBe(false);
  });
});
