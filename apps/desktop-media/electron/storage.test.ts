import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readSettings, waitForSettingsWrites, writeSettings } from "./storage";
import type { FolderStatusJobId } from "../src/shared/folder-status";
import { DEFAULT_APP_SETTINGS, DEFAULT_FACE_DETECTION_SETTINGS } from "../src/shared/ipc";
import { DEFAULT_NAVIGATION_PANEL_SETTINGS, type NavigationPanelSettings } from "../src/shared/navigation-panel-settings";

let userDataPath: string;

beforeEach(async () => {
  userDataPath = await fs.mkdtemp(path.join(os.tmpdir(), "emk-storage-test-"));
});

afterEach(async () => {
  await fs.rm(userDataPath, { recursive: true, force: true }).catch(() => undefined);
});

describe("readSettings (no auto-writeback)", () => {
  it("returns sanitized defaults when file is missing without writing back to disk", async () => {
    const before = await fs.readdir(userDataPath);
    expect(before.includes("media-settings.json")).toBe(false);

    const settings = await readSettings(userDataPath);

    const after = await fs.readdir(userDataPath);
    expect(after.includes("media-settings.json")).toBe(false);
    expect(settings.folderScanning.writeEmbeddedMetadataOnUserEdit).toBe(false);
    expect(settings.folderScanning.folderAiSummaryCacheTtlHours).toBe(4);
    expect(settings.folderScanning.folderDashboardLayout).toBe("compact");
    expect(settings.folderScanning.faceSummaryCardToneMode).toBe("balanced");
    expect(settings.folderScanning.summaryCardDetailLevelByCard).toEqual({});
    expect(typeof settings.clientId).toBe("string");
    expect(settings.clientId.length).toBeGreaterThan(0);
    expect(settings.guidedExperience.helpTopics).toEqual({});
  });

  it("preserves user-set values across reads (does not race-overwrite)", async () => {
    await writeSettings(userDataPath, {
      ...DEFAULT_APP_SETTINGS,
      clientId: "test-client-id",
      folderScanning: {
        ...DEFAULT_APP_SETTINGS.folderScanning,
        writeEmbeddedMetadataOnUserEdit: true,
      },
    });

    const a = await readSettings(userDataPath);
    const b = await readSettings(userDataPath);

    expect(a.folderScanning.writeEmbeddedMetadataOnUserEdit).toBe(true);
    expect(b.folderScanning.writeEmbeddedMetadataOnUserEdit).toBe(true);
    expect(a.clientId).toBe("test-client-id");
    expect(b.clientId).toBe("test-client-id");
  });

  it("keeps the face summary card color and drops an unknown value", async () => {
    await writeSettings(userDataPath, {
      ...DEFAULT_APP_SETTINGS,
      clientId: "test-client-id",
      folderScanning: {
        ...DEFAULT_APP_SETTINGS.folderScanning,
        faceSummaryCardToneMode: "worst",
        summaryCardDetailLevelByCard: { face: "summary" },
      },
    });
    const kept = await readSettings(userDataPath);
    expect(kept.folderScanning.faceSummaryCardToneMode).toBe("worst");
    expect(kept.folderScanning.summaryCardDetailLevelByCard).toEqual({ face: "summary" });

    const settingsPath = path.join(userDataPath, "media-settings.json");
    const raw = JSON.parse(await fs.readFile(settingsPath, "utf8")) as {
      folderScanning: { faceSummaryCardToneMode: string };
    };
    raw.folderScanning.faceSummaryCardToneMode = "nope";
    await fs.writeFile(settingsPath, JSON.stringify(raw));
    const sanitized = await readSettings(userDataPath);
    expect(sanitized.folderScanning.faceSummaryCardToneMode).toBe("balanced");
    const ttlRaw = JSON.parse(await fs.readFile(settingsPath, "utf8")) as {
      folderScanning: { folderAiSummaryCacheTtlHours?: number };
    };
    ttlRaw.folderScanning.folderAiSummaryCacheTtlHours = 3;
    await fs.writeFile(settingsPath, JSON.stringify(ttlRaw));
    const ttlSanitized = await readSettings(userDataPath);
    expect(ttlSanitized.folderScanning.folderAiSummaryCacheTtlHours).toBe(4);
    expect(sanitized.folderScanning.summaryCardDetailLevelByCard).toEqual({ face: "summary" });
  });

  it("keeps the dashboard layout and drops an unknown value", async () => {
    await writeSettings(userDataPath, {
      ...DEFAULT_APP_SETTINGS,
      clientId: "test-client-id",
      folderScanning: { ...DEFAULT_APP_SETTINGS.folderScanning, folderDashboardLayout: "classic" },
    });
    expect((await readSettings(userDataPath)).folderScanning.folderDashboardLayout).toBe("classic");

    const settingsPath = path.join(userDataPath, "media-settings.json");
    const raw = JSON.parse(await fs.readFile(settingsPath, "utf8")) as {
      folderScanning: { folderDashboardLayout: string };
    };
    raw.folderScanning.folderDashboardLayout = "nope";
    await fs.writeFile(settingsPath, JSON.stringify(raw));
    expect((await readSettings(userDataPath)).folderScanning.folderDashboardLayout).toBe("compact");
  });

  it.each([
    ["green", ["semantic", "face"]],
    ["red", ["semantic", "face", "photo"]],
  ])("takes the folder status jobs from the old color %s without writing the file", async (color, expected) => {
    const settingsPath = path.join(userDataPath, "media-settings.json");
    const stored = JSON.stringify({ photoAnalysis: { folderIconWhenPhotoAnalysisPending: color } });
    await fs.writeFile(settingsPath, stored);

    expect((await readSettings(userDataPath)).folderScanning.folderStatusJobs).toEqual(expected);
    expect((await readSettings(userDataPath)).folderScanning.folderStatusJobs).toEqual(expected);
    expect(await fs.readFile(settingsPath, "utf8")).toBe(stored);

    await writeSettings(userDataPath, await readSettings(userDataPath));
    expect(await fs.readFile(settingsPath, "utf8")).not.toContain("folderIconWhenPhotoAnalysisPending");
    expect((await readSettings(userDataPath)).folderScanning.folderStatusJobs).toEqual(expected);
  });

  it.each<[string, FolderStatusJobId[]]>([
    ["an own choice", ["photo", "speech"]],
    ["no job", []],
  ])("keeps %s of folder status jobs, also beside an old color", async (_name, folderStatusJobs) => {
    await writeSettings(userDataPath, {
      ...DEFAULT_APP_SETTINGS,
      clientId: "test-client-id",
      folderScanning: { ...DEFAULT_APP_SETTINGS.folderScanning, folderStatusJobs },
    });
    expect((await readSettings(userDataPath)).folderScanning.folderStatusJobs).toEqual(folderStatusJobs);

    const settingsPath = path.join(userDataPath, "media-settings.json");
    const raw = JSON.parse(await fs.readFile(settingsPath, "utf8")) as { photoAnalysis: Record<string, unknown> };
    raw.photoAnalysis.folderIconWhenPhotoAnalysisPending = "green";
    await fs.writeFile(settingsPath, JSON.stringify(raw));
    expect((await readSettings(userDataPath)).folderScanning.folderStatusJobs).toEqual(folderStatusJobs);
  });

  it("sanitizes guidedExperience helpTopics (drops unknown ids) and round-trips valid topics", async () => {
    const settingsPath = path.join(userDataPath, "media-settings.json");
    await fs.mkdir(userDataPath, { recursive: true });
    await fs.writeFile(
      settingsPath,
      JSON.stringify({
        ...DEFAULT_APP_SETTINGS,
        clientId: "guided-client",
        guidedExperience: {
          helpTopics: {
            "documents:invoices-receipts": {
              helpWizardDismissed: true,
              dismissedAt: "2026-01-01T00:00:00.000Z",
            },
            "bogus:topic": { helpWizardDismissed: true },
          },
        },
      }),
      "utf-8",
    );

    const read = await readSettings(userDataPath);
    expect(Object.keys(read.guidedExperience.helpTopics)).toEqual(["documents:invoices-receipts"]);
    expect(read.guidedExperience.helpTopics["documents:invoices-receipts"]?.helpWizardDismissed).toBe(true);
    expect(read.guidedExperience.helpTopics["documents:invoices-receipts"]?.dismissedAt).toBe(
      "2026-01-01T00:00:00.000Z",
    );

    await writeSettings(userDataPath, read);
    const read2 = await readSettings(userDataPath);
    expect(read2.guidedExperience.helpTopics["documents:invoices-receipts"]?.helpWizardDismissed).toBe(true);
  });
});

describe("writeSettings (atomic via tmpfile + rename)", () => {
  it("never leaves an empty/partial settings file visible to concurrent readers", async () => {
    const settingsWithEmbedTrue = {
      ...DEFAULT_APP_SETTINGS,
      clientId: "atomic-client",
      folderScanning: {
        ...DEFAULT_APP_SETTINGS.folderScanning,
        writeEmbeddedMetadataOnUserEdit: true,
      },
    };
    await writeSettings(userDataPath, settingsWithEmbedTrue);

    let observedFalse = false;
    const reader = (async () => {
      // 80 reads × ~1ms each interleaves heavily with the rapid rewrites below.
      for (let i = 0; i < 80; i += 1) {
        const s = await readSettings(userDataPath);
        if (s.folderScanning.writeEmbeddedMetadataOnUserEdit !== true) {
          observedFalse = true;
        }
        await new Promise((r) => setTimeout(r, 0));
      }
    })();

    const writer = (async () => {
      for (let i = 0; i < 40; i += 1) {
        await writeSettings(userDataPath, settingsWithEmbedTrue);
      }
    })();

    await Promise.all([reader, writer]);
    expect(observedFalse).toBe(false);
  });

  it("never returns a partial/empty file even under interleaved writes/reads of different values", async () => {
    // Alternate between two distinct, valid snapshots; readers must always observe one of them
    // (never the sanitized defaults that would result from parsing an empty/half-written file).
    const snapshotA = {
      ...DEFAULT_APP_SETTINGS,
      clientId: "client-a",
      folderScanning: {
        ...DEFAULT_APP_SETTINGS.folderScanning,
        writeEmbeddedMetadataOnUserEdit: true,
      },
    };
    const snapshotB = {
      ...DEFAULT_APP_SETTINGS,
      clientId: "client-b",
      folderScanning: {
        ...DEFAULT_APP_SETTINGS.folderScanning,
        writeEmbeddedMetadataOnUserEdit: true,
      },
    };
    await writeSettings(userDataPath, snapshotA);

    const writer = (async () => {
      for (let i = 0; i < 30; i += 1) {
        await writeSettings(userDataPath, i % 2 === 0 ? snapshotB : snapshotA);
      }
    })();
    const reader = (async () => {
      for (let i = 0; i < 60; i += 1) {
        const s = await readSettings(userDataPath);
        // writeEmbedded is set on both snapshots; partial-file fallback would expose `false`.
        expect(s.folderScanning.writeEmbeddedMetadataOnUserEdit).toBe(true);
        expect(s.clientId === "client-a" || s.clientId === "client-b").toBe(true);
      }
    })();
    await Promise.all([writer, reader]);
  });
});

describe("waitForSettingsWrites", () => {
  it("waits for a save that has begun", async () => {
    const save = writeSettings(userDataPath, { ...DEFAULT_APP_SETTINGS, clientId: "late-save" });

    await waitForSettingsWrites();

    const raw = await fs.readFile(path.join(userDataPath, "media-settings.json"), "utf-8");
    expect(JSON.parse(raw)).toMatchObject({ clientId: "late-save" });
    await save;
  });

  it("resolves when a save failed", async () => {
    // A file in place of the folder makes the save fail.
    const blockedPath = path.join(userDataPath, "blocked");
    await fs.writeFile(blockedPath, "");
    const save = writeSettings(blockedPath, { ...DEFAULT_APP_SETTINGS, clientId: "failed-save" });
    const outcome = expect(save).rejects.toThrow();

    await expect(waitForSettingsWrites()).resolves.toBeUndefined();
    await outcome;
  });
});

describe("readSettings layout of the left panel", () => {
  const settingsPath = (): string => path.join(userDataPath, "media-settings.json");

  it("starts in icons only after a collapsed old sidebar, without writing the file", async () => {
    const raw = JSON.stringify({ sidebarCollapsed: true });
    await fs.writeFile(settingsPath(), raw);
    const expected = { ...DEFAULT_NAVIGATION_PANEL_SETTINGS, layout: "icon" };
    expect((await readSettings(userDataPath)).navigationPanel).toEqual(expected);
    expect((await readSettings(userDataPath)).navigationPanel).toEqual(expected);
    expect(await fs.readFile(settingsPath(), "utf8")).toBe(raw);
  });

  it("prefers the stored layout over the old sidebar", async () => {
    await fs.writeFile(
      settingsPath(),
      JSON.stringify({ sidebarCollapsed: true, navigationPanel: { layout: "expanded", visible: false } }),
    );
    expect((await readSettings(userDataPath)).navigationPanel).toEqual({
      ...DEFAULT_NAVIGATION_PANEL_SETTINGS,
      visible: false,
    });
  });

  it("no longer saves the value of the old sidebar", async () => {
    await fs.writeFile(settingsPath(), JSON.stringify({ sidebarCollapsed: true }));
    const settings = await readSettings(userDataPath);
    expect(settings).not.toHaveProperty("sidebarCollapsed");
    await writeSettings(userDataPath, settings);
    const saved = JSON.parse(await fs.readFile(settingsPath(), "utf8")) as Record<string, unknown>;
    expect(saved).not.toHaveProperty("sidebarCollapsed");
    expect((await readSettings(userDataPath)).navigationPanel.layout).toBe("icon");
  });

  it("keeps a complete own choice", async () => {
    const navigationPanel: NavigationPanelSettings = {
      layout: "icon",
      visible: false,
      edgeReveal: true,
      floatOverPage: true,
      hideOnItemSelect: true,
    };
    await writeSettings(userDataPath, { ...DEFAULT_APP_SETTINGS, clientId: "test-client-id", navigationPanel });
    expect((await readSettings(userDataPath)).navigationPanel).toEqual(navigationPanel);
  });
});

describe("readSettings face landmark refinement", () => {
  it("forces faceLandmarkRefinement.enabled to true even when the file had it disabled", async () => {
    const userDataPath = await fs.mkdtemp(path.join(os.tmpdir(), "emk-storage-face-lm-"));
    try {
      const settingsPath = path.join(userDataPath, "media-settings.json");
      await fs.mkdir(userDataPath, { recursive: true });
      await fs.writeFile(
        settingsPath,
        JSON.stringify({
          ...DEFAULT_APP_SETTINGS,
          clientId: "test-client-face-lm",
          faceDetection: {
            ...DEFAULT_FACE_DETECTION_SETTINGS,
            faceLandmarkRefinement: {
              ...DEFAULT_FACE_DETECTION_SETTINGS.faceLandmarkRefinement,
              enabled: false,
            },
          },
        }),
        "utf-8",
      );

      const read = await readSettings(userDataPath);
      expect(read.faceDetection.faceLandmarkRefinement.enabled).toBe(true);
      expect(read.faceDetection.faceLandmarkRefinement.model).toBe(
        DEFAULT_FACE_DETECTION_SETTINGS.faceLandmarkRefinement.model,
      );
    } finally {
      await fs.rm(userDataPath, { recursive: true, force: true }).catch(() => undefined);
    }
  });
});

describe("readSettings video face detection", () => {
  it("defaults detectFacesInVideoFiles on and clamps the sample interval", async () => {
    const userDataPath = await fs.mkdtemp(path.join(os.tmpdir(), "emk-storage-video-face-"));
    try {
      const settingsPath = path.join(userDataPath, "media-settings.json");
      await fs.mkdir(userDataPath, { recursive: true });
      await fs.writeFile(
        settingsPath,
        JSON.stringify({
          ...DEFAULT_APP_SETTINGS,
          clientId: "test-client-video-face",
          faceDetection: {
            ...DEFAULT_FACE_DETECTION_SETTINGS,
            videoFaceSampleIntervalSec: 99,
          },
        }),
        "utf-8",
      );

      const read = await readSettings(userDataPath);
      expect(read.faceDetection.detectFacesInVideoFiles).toBe(true);
      expect(read.faceDetection.videoFaceSampleIntervalSec).toBe(5);
    } finally {
      await fs.rm(userDataPath, { recursive: true, force: true }).catch(() => undefined);
    }
  });
});
