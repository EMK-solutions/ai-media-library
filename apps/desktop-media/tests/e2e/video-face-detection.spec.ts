import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "./fixtures/app-fixture";
import { clickSidebarLibraryRoot } from "./fixtures/desktop-sidebar";
import { mockFolderDialog } from "./fixtures/mock-dialog";
import { removeLibraryFolderInUse } from "./fixtures/test-images";

test.use({ e2eVideoFaceStub: true });

test.describe("Video face detection", () => {
  test("processes videos, stores a face track, and counts a clip with no face as done", async ({
    electronApp,
    mainWindow,
  }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-video-face-e2e-"));
    fs.writeFileSync(path.join(folder, "person.mp4"), "video");
    fs.writeFileSync(path.join(folder, "no-face-video.mp4"), "video");
    try {
      const settings = await mainWindow.evaluate(async () => window.desktopApi.getSettings());
      expect(settings.faceDetection.detectFacesInVideoFiles).toBe(true);
      expect(settings.faceDetection.videoFaceSampleIntervalSec).toBe(1);

      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__videoFaceDetails = [];
        // @ts-expect-error test probe
        window.__videoFaceUnsub = window.desktopApi.pipelines.onJobProgress((event) => {
          if (event.pipelineId !== "face-detection") return;
          // @ts-expect-error test probe
          window.__videoFaceDetails.push(event.progress.details);
        });
      });

      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      const expand = mainWindow.getByRole("button", { name: "Expand background operations panel" });
      if (await expand.isVisible().catch(() => false)) {
        await expand.click();
      }
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__dockTexts = [] as string[];
        const remember = (): void => {
          const queue = document.querySelector('[aria-label="Pipeline queue"]');
          const text = queue?.textContent?.replace(/\s+/g, " ").trim() ?? "";
          // @ts-expect-error test probe
          const log = window.__dockTexts as string[];
          if (text.length > 0 && log[log.length - 1] !== text) log.push(text);
        };
        // @ts-expect-error test probe
        window.__dockObs?.disconnect();
        const observer = new MutationObserver(() => remember());
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        // @ts-expect-error test probe
        window.__dockObs = observer;
        remember();
      });
      await mainWindow.getByRole("button", { name: "More actions" }).click();
      await mainWindow.locator(".desktop-actions-menu").getByTitle("Start face detection").click();

      await expect.poll(async () => {
        return mainWindow.evaluate(async (folderPath) => {
          const coverage = await window.desktopApi.getFolderAiCoverage(folderPath, false);
          return { done: coverage.face.doneCount, failed: coverage.face.failedCount, total: coverage.face.totalImages };
        }, folder);
      }).toEqual({ done: 2, failed: 0, total: 2 });

      const progress = await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        const details = (window.__videoFaceDetails ?? []) as Array<{
          videoProcessed?: number;
          videosWithFaces?: number;
          currentFile?: string;
        } | null>;
        const rows = details.filter((row): row is { videoProcessed?: number; videosWithFaces?: number; currentFile?: string } => Boolean(row));
        return {
          last: [...rows].reverse().find((row) => typeof row.videoProcessed === "number") ?? null,
          files: rows.map((row) => row.currentFile ?? ""),
        };
      });
      expect(progress.last).toMatchObject({ videoProcessed: 2, videosWithFaces: 1 });
      expect(progress.files.some((file) => file.toLowerCase().includes("person.mp4"))).toBe(true);
      expect(progress.files.some((file) => file.toLowerCase().includes("no-face-video.mp4"))).toBe(true);

      const dockLog = await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        return (window.__dockTexts ?? []) as string[];
      });
      expect(dockLog.some((text) => text.includes("Processing: person.mp4"))).toBe(true);
      const queue = mainWindow.getByLabel("Pipeline queue");
      await expect(queue.getByText("Processing: person.mp4")).toHaveCount(0);
      await expect(queue.getByText("Processing: no-face-video.mp4")).toHaveCount(0);
      const completed = queue.getByRole("button", { name: /^Completed \(/ });
      if ((await completed.getAttribute("aria-expanded")) !== "true") {
        await completed.click();
      }
      await expect(queue.getByText("2 / 2", { exact: true })).toBeVisible();
      await expect(queue.getByText("with faces: 1", { exact: true })).toBeVisible();

      const collapse = mainWindow.getByRole("button", { name: "Collapse background operations panel" });
      if (await collapse.isVisible().catch(() => false)) {
        await collapse.click();
      }
      await mainWindow.getByText("person.mp4", { exact: true }).click();
      await expect(mainWindow.locator(".media-swiper-theme")).toBeVisible({ timeout: 20_000 });
      await mainWindow.getByRole("button", { name: "Show info" }).click();
      await mainWindow.getByRole("tab", { name: /Face tags/ }).click();
      await expect(mainWindow.getByRole("img", { name: "Face #1" })).toBeVisible();
      await expect(mainWindow.getByRole("button", { name: "Remove person tag from face" })).toBeVisible();
      await expect(mainWindow.getByText("Face tags are available for images only.")).toHaveCount(0);
      await expect(mainWindow.getByRole("button", { name: "Detect faces - local" })).toHaveCount(0);
      await expect(mainWindow.locator('div[style*="border-radius: 16"]')).toHaveCount(0);
      await expect(mainWindow.getByText("Click a face entry to highlight the corresponding bounding box on the photo.")).toHaveCount(0);

      await mainWindow.getByRole("button", { name: "Close viewer" }).click();
      await expect(mainWindow.locator(".media-swiper-theme")).toHaveCount(0);
      await mainWindow.getByText("no-face-video.mp4", { exact: true }).click();
      await expect(mainWindow.locator(".media-swiper-theme")).toBeVisible({ timeout: 20_000 });
      await mainWindow.getByRole("button", { name: "Show info" }).click();
      await mainWindow.getByRole("tab", { name: /Face tags/ }).click();
      await expect(mainWindow.getByText("No faces detected for this media item yet.")).toBeVisible();
      await expect(mainWindow.locator('div[style*="border-radius: 16"]')).toHaveCount(0);
    } finally {
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__videoFaceUnsub?.();
        // @ts-expect-error test probe
        window.__dockObs?.disconnect();
      });
      await removeLibraryFolderInUse(folder);
    }
  });
});
