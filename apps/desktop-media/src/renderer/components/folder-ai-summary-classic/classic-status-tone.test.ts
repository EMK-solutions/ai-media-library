import { describe, expect, it } from "vitest";
import { combineSummaryTones, folderScanCardTone, missingSearchLineTone } from "./classic-status-tone";

describe("folderScanCardTone", () => {
  it("stays amber at 98% when 676 of 40545 files still need a scan", () => {
    expect(
      folderScanCardTone({
        loading: false,
        hasQuickScan: true,
        filesCovered: 39869,
        filesMissingFullScan: 676,
        addedChanged: 0,
        scanIsOutdated: false,
      }),
    ).toBe("amber");
  });

  it("is red only when no file has been fully scanned", () => {
    expect(
      folderScanCardTone({
        loading: false,
        hasQuickScan: true,
        filesCovered: 0,
        filesMissingFullScan: 100,
        addedChanged: 0,
        scanIsOutdated: false,
      }),
    ).toBe("red");
  });

  it("is green when every file is scanned and the scan is recent", () => {
    expect(
      folderScanCardTone({
        loading: false,
        hasQuickScan: true,
        filesCovered: 40545,
        filesMissingFullScan: 0,
        addedChanged: 0,
        scanIsOutdated: false,
      }),
    ).toBe("green");
  });

  it("is amber when every file is scanned but the scan is older than the setting", () => {
    expect(
      folderScanCardTone({
        loading: false,
        hasQuickScan: true,
        filesCovered: 40545,
        filesMissingFullScan: 0,
        addedChanged: 0,
        scanIsOutdated: true,
      }),
    ).toBe("amber");
  });
});

describe("combineSummaryTones", () => {
  it("uses the only column that has a status", () => {
    expect(combineSummaryTones("green", "neutral", "balanced")).toBe("green");
    expect(combineSummaryTones("neutral", "red", "worst")).toBe("red");
    expect(combineSummaryTones("neutral", "neutral", "primary")).toBe("neutral");
  });

  it("lets the left column drive the card", () => {
    expect(combineSummaryTones("green", "red", "primary")).toBe("green");
    expect(combineSummaryTones("amber", "green", "primary")).toBe("amber");
  });

  it("uses the worse color, with red ahead of amber", () => {
    expect(combineSummaryTones("green", "green", "worst")).toBe("green");
    expect(combineSummaryTones("green", "amber", "worst")).toBe("amber");
    expect(combineSummaryTones("amber", "amber", "worst")).toBe("amber");
    expect(combineSummaryTones("green", "red", "worst")).toBe("red");
    expect(combineSummaryTones("red", "amber", "worst")).toBe("red");
  });

  it("stays green or red only when both columns agree, otherwise amber", () => {
    expect(combineSummaryTones("green", "green", "balanced")).toBe("green");
    expect(combineSummaryTones("red", "red", "balanced")).toBe("red");
    expect(combineSummaryTones("green", "amber", "balanced")).toBe("amber");
    expect(combineSummaryTones("amber", "amber", "balanced")).toBe("amber");
    expect(combineSummaryTones("red", "green", "balanced")).toBe("amber");
    expect(combineSummaryTones("red", "amber", "balanced")).toBe("amber");
  });
});

describe("missingSearchLineTone", () => {
  const pipeline = { doneCount: 5, failedCount: 0, totalImages: 6, label: "partial" as const, videosWithoutVoiceCount: 1 };

  it("is red while no spoken video is in search, amber once one is", () => {
    expect(missingSearchLineTone({ ...pipeline, speechMissingSearchCount: 4 })).toBe("red");
    expect(missingSearchLineTone({ ...pipeline, speechMissingSearchCount: 3 })).toBe("amber");
  });
});
