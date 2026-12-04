import { describe, expect, it } from "vitest";
import {
  METADATA_SCAN_LARGE_FILE_MIN_BYTES,
  metadataScanPhaseStep,
  entriesMissingContentHash,
  partitionMetadataScanEntries,
  planMetadataScanPhases,
  readMetadataScanEntrySizes,
} from "./metadata-scan-waves";

const file = (path: string): { path: string } => ({ path });

describe("partitionMetadataScanEntries", () => {
  it("keeps a 64 MiB file with the first wave and sends anything larger to the second", () => {
    const sizes = new Map<string, number>([
      ["a.jpg", 8 * 1024 * 1024],
      ["b.dng", METADATA_SCAN_LARGE_FILE_MIN_BYTES],
      ["c.mp4", METADATA_SCAN_LARGE_FILE_MIN_BYTES + 1],
    ]);
    const split = partitionMetadataScanEntries(
      [file("a.jpg"), file("b.dng"), file("c.mp4")],
      sizes,
    );
    expect(split.smallEntries.map((entry) => entry.path)).toEqual(["a.jpg", "b.dng"]);
    expect(split.largeEntries.map((entry) => entry.path)).toEqual(["c.mp4"]);
  });

  it("treats a missing size as a small file", () => {
    const split = partitionMetadataScanEntries([file("gone.jpg")], new Map());
    expect(split.smallEntries).toHaveLength(1);
    expect(split.largeEntries).toHaveLength(0);
  });
});

describe("readMetadataScanEntrySizes", () => {
  it("records 0 when the file cannot be read", async () => {
    const sizes = await readMetadataScanEntrySizes(["ok.jpg", "missing.jpg"], async (filePath) => {
      if (filePath === "missing.jpg") throw new Error("missing");
      return { size: 12 };
    });
    expect(sizes.get("ok.jpg")).toBe(12);
    expect(sizes.get("missing.jpg")).toBe(0);
  });
});

describe("entriesMissingContentHash", () => {
  it("keeps a file whose catalog hash is empty and drops one that already has a hash", () => {
    const entries = [{ path: "a.mp4" }, { path: "b.mp4" }];
    const hashes = new Map<string, string | null>([
      ["a.mp4", null],
      ["b.mp4", "abc"],
    ]);
    expect(entriesMissingContentHash(entries, hashes).map((entry) => entry.path)).toEqual(["a.mp4"]);
  });
});

describe("planMetadataScanPhases", () => {
  it("stays at three steps when every file is small and GPS is off", () => {
    expect(planMetadataScanPhases({ gpsGeocodingEnabled: false, smallFileCount: 4, largeFileCount: 0 })).toEqual([
      "preparing",
      "scanning",
      "finalizing",
    ]);
  });

  it("adds geocoding without a large-file step when GPS is on", () => {
    expect(planMetadataScanPhases({ gpsGeocodingEnabled: true, smallFileCount: 4, largeFileCount: 0 })).toEqual([
      "preparing",
      "scanning",
      "geocoding",
      "finalizing",
    ]);
  });

  it("adds one large-file step, known before the run, when any file is over 64 MiB", () => {
    expect(planMetadataScanPhases({ gpsGeocodingEnabled: false, smallFileCount: 4, largeFileCount: 2 })).toEqual([
      "preparing",
      "scanning",
      "large-files",
      "finalizing",
    ]);
    expect(planMetadataScanPhases({ gpsGeocodingEnabled: true, smallFileCount: 4, largeFileCount: 2 })).toEqual([
      "preparing",
      "scanning",
      "large-files",
      "geocoding",
      "finalizing",
    ]);
  });

  it("starts on large files when the folder has no smaller files", () => {
    const phases = planMetadataScanPhases({ gpsGeocodingEnabled: false, smallFileCount: 0, largeFileCount: 2 });
    expect(phases).toEqual(["large-files", "finalizing"]);
    expect(metadataScanPhaseStep(phases, "large-files")).toBe(1);
    expect(metadataScanPhaseStep(phases, "finalizing")).toBe(2);
  });

  it("puts fingerprinting of files over 128 MiB after geocoding and before finalizing", () => {
    expect(
      planMetadataScanPhases({
        gpsGeocodingEnabled: true,
        smallFileCount: 4,
        largeFileCount: 2,
        oversizedHashCount: 1,
      }),
    ).toEqual(["preparing", "scanning", "large-files", "geocoding", "hashing-large", "finalizing"]);
  });

  it("keeps preparing and scanning for an empty file list", () => {
    expect(planMetadataScanPhases({ gpsGeocodingEnabled: false, smallFileCount: 0, largeFileCount: 0 })).toEqual([
      "preparing",
      "scanning",
      "finalizing",
    ]);
  });
});
