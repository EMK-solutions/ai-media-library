import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot } from "../e2e/fixtures/desktop-sidebar";
import { mockFolderDialog } from "../e2e/fixtures/mock-dialog";
import {
  capture,
  captureBothSizes,
  dismissScanCard,
  mainPanel,
  openAllDetails,
  prepareWindow,
} from "./capture-helpers";
import { FACE_PHOTO } from "./mock-library-content";
import { createViewerLibrary, mockPhotoRecord, mockViewerFaces } from "./mock-viewer-content";
import { mockPeople } from "./visual-library-steps";

const viewer = (page: Page): Locator => page.locator(".media-swiper-theme");

async function openViewerLibrary(electronApp: ElectronApplication, page: Page): Promise<string> {
  const root = await createViewerLibrary();
  await mockFolderDialog(electronApp, root);
  await page.getByRole("button", { name: "Add library folder" }).click();
  await clickSidebarLibraryRoot(page, root);
  await page.evaluate(async (folderPath) => {
    await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true });
  }, root);
  await expect(mainPanel(page).locator("img[alt]")).toHaveCount(3, { timeout: 60_000 });
  await dismissScanCard(page);
  return root;
}

async function openInViewer(page: Page, name: string): Promise<void> {
  const grid = page.getByTestId("desktop-folder-thumbnails-grid");
  await grid.getByText(name, { exact: true }).click({ force: true });
  await expect(viewer(page)).toBeVisible();
}

/** Stops every video at its first second, so the picture is the same in every run. */
async function holdVideos(page: Page): Promise<void> {
  const videos = viewer(page).locator("video[controls]");
  await videos.evaluateAll((elements) => {
    for (const video of elements as HTMLVideoElement[]) {
      video.pause();
      video.currentTime = 1;
    }
  });
  await expect
    .poll(() => videos.evaluateAll((elements) => elements.every((video) => !(video as HTMLVideoElement).seeking)))
    .toBe(true);
}

test.beforeEach(async ({ mainWindow }) => {
  test.setTimeout(600_000);
  await prepareWindow(mainWindow);
});

test("viewer on photos and a video", async ({ electronApp, mainWindow }) => {
  await openViewerLibrary(electronApp, mainWindow);
  for (const color of ["white", "black"]) {
    await openInViewer(mainWindow, `${color}.jpg`);
    await captureBothSizes(mainWindow, `94-viewer-${color}`);
    if (color === "white") {
      await mainWindow.getByRole("button", { name: "Next item" }).focus();
      await mainWindow.keyboard.press("Shift+Tab");
      await expect(mainWindow.getByRole("button", { name: "Previous item" })).toBeFocused();
      await capture(mainWindow, "95-viewer-focus");
    }
    await mainWindow.getByRole("button", { name: "Close viewer" }).click();
  }

  await openInViewer(mainWindow, FACE_PHOTO);
  await mainWindow.getByRole("button", { name: "Play slideshow" }).click();
  // The next photo comes after four seconds, which is less than a capture needs.
  await mainWindow.getByRole("button", { name: "Pause slideshow" }).focus();
  await mainWindow.screenshot({ path: path.join(process.env.EMK_VISUAL_OUT_DIR!, "96-viewer-slideshow.png") });
  await mainWindow.getByRole("button", { name: "Pause slideshow" }).click();
  await mainWindow.getByRole("button", { name: "Close viewer" }).click();

  await openInViewer(mainWindow, "clip.mp4");
  await holdVideos(mainWindow);
  await captureBothSizes(mainWindow, "97-viewer-video");
  await mainWindow.getByRole("button", { name: "Show info" }).click();
  await expect(mainWindow.locator(".desktop-info-section-title", { hasText: "Video data" })).toBeVisible();
  await holdVideos(mainWindow);
  await captureBothSizes(mainWindow, "98-info-video");
});

test("info panel tabs", async ({ electronApp, mainWindow }) => {
  await mockPeople(electronApp);
  await mockViewerFaces(electronApp);
  const root = await openViewerLibrary(electronApp, mainWindow);
  await mockPhotoRecord(electronApp, mainWindow, path.join(root, FACE_PHOTO));
  await openInViewer(mainWindow, FACE_PHOTO);
  await mainWindow.getByRole("button", { name: "Show info" }).click();
  await expect(mainWindow.getByText("Date extracted from file path")).toBeVisible();
  await captureBothSizes(mainWindow, "99-info-closed");
  await openAllDetails(viewer(mainWindow));
  await captureBothSizes(mainWindow, "99-info-open");

  await mainWindow.getByRole("tab", { name: /^Face tags/ }).click();
  await expect(mainWindow.getByRole("img", { name: "Face #3" })).toBeVisible();
  await captureBothSizes(mainWindow, "100-info-faces");
  await mainWindow.getByRole("img", { name: "Face #1" }).click();
  await mainWindow.getByRole("combobox").nth(1).click();
  await mainWindow.getByRole("option", { name: "Create new person tag..." }).click();
  await mainWindow.getByRole("button", { name: "Create and assign" }).click();
  await expect(mainWindow.getByText("Please enter a person tag name.")).toBeVisible();
  await captureBothSizes(mainWindow, "101-info-new-person");
  await mainWindow.getByRole("button", { name: "Cancel", exact: true }).click();
  await mainWindow.getByRole("button", { name: "Detect faces - local" }).click();
  await expect(mainWindow.getByText("No faces detected for this photo.")).toBeVisible();
  await capture(mainWindow, "102-info-no-faces-found");

  await mainWindow.getByRole("tab", { name: "Metadata" }).click();
  await mainWindow.getByRole("button", { name: "Expand image_analysis" }).click();
  await mainWindow.getByRole("button", { name: "Expand edit_suggestions" }).click();
  await captureBothSizes(mainWindow, "103-info-metadata");
});
