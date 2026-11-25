import { expect, test } from "./fixtures/app-fixture";
import {
  hasE2eMixedMediaAssets,
  E2E_MEDIA_MIXED_DIR,
  openE2eMixedMediaLibrary,
  readMixedMediaNames,
  switchToGridView,
} from "./fixtures/e2e-media-mixed-library";

const mixedAssetsMissing = `Missing mixed media fixtures under ${E2E_MEDIA_MIXED_DIR}`;

async function expectGridTitles(
  mainWindow: import("@playwright/test").Page,
  visible: string[],
  hidden: string[],
): Promise<void> {
  const grid = mainWindow.getByTestId("desktop-folder-thumbnails-grid");
  for (const title of visible) {
    await expect(grid.getByText(title, { exact: true })).toBeVisible();
  }
  for (const title of hidden) {
    await expect(grid.getByText(title, { exact: true })).toHaveCount(0);
  }
}

test.describe("Folder media kind filters", () => {
  test("video and photo counts toggle an exclusive filter that combines with the filter menu", async ({
    electronApp,
    mainWindow,
  }) => {
    test.skip(!hasE2eMixedMediaAssets(), mixedAssetsMissing);

    await openE2eMixedMediaLibrary(electronApp, mainWindow);
    await switchToGridView(mainWindow);

    const { imageNames, videoNames } = await readMixedMediaNames(mainWindow);
    expect(imageNames.length).toBeGreaterThan(0);
    expect(videoNames.length).toBeGreaterThan(0);

    const videosButton = mainWindow.getByRole("button", { name: "Show only videos" });
    const photosButton = mainWindow.getByRole("button", { name: "Show only photos" });
    await expect(videosButton).toBeVisible();
    await expect(photosButton).toBeVisible();

    await videosButton.click();
    await expect(videosButton).toHaveAttribute("aria-pressed", "true");
    await expect(photosButton).toHaveAttribute("aria-pressed", "false");
    await expectGridTitles(mainWindow, videoNames, imageNames);

    await videosButton.click();
    await expect(videosButton).toHaveAttribute("aria-pressed", "false");
    await expectGridTitles(mainWindow, [...videoNames, ...imageNames], []);

    await photosButton.click();
    await expect(photosButton).toHaveAttribute("aria-pressed", "true");
    await expect(videosButton).toHaveAttribute("aria-pressed", "false");
    await expectGridTitles(mainWindow, imageNames, videoNames);

    await mainWindow.getByTestId("desktop-quick-filters-trigger").click();
    await mainWindow.getByRole("checkbox", { name: "Location contains" }).click();
    await mainWindow.getByPlaceholder("e.g. Paris").fill("zzz-no-such-place");
    await expectGridTitles(mainWindow, [], [...imageNames, ...videoNames]);
    await expect(photosButton).toHaveAttribute("aria-pressed", "true");
  });
});
