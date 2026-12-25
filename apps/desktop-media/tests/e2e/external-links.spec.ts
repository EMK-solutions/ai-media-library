import type { ElectronApplication, Page } from "@playwright/test";
import { expect, test } from "./fixtures/app-fixture";
import { mainDesktopSidebar } from "./fixtures/desktop-sidebar";
import { sidebarButton, waitForStoredSettings } from "./fixtures/navigation-rules-helpers";

/** Set in the main process, where it takes the place of the default browser. */
type RecorderGlobal = typeof globalThis & { emkOpenedUrls: string[] };

async function recordOpenedUrls(electronApp: ElectronApplication): Promise<void> {
  await electronApp.evaluate(({ shell }) => {
    const recorder = globalThis as RecorderGlobal;
    recorder.emkOpenedUrls = [];
    shell.openExternal = async (url: string): Promise<void> => {
      recorder.emkOpenedUrls.push(url);
    };
  });
}

function openedUrls(electronApp: ElectronApplication): Promise<string[]> {
  return electronApp.evaluate(() => (globalThis as RecorderGlobal).emkOpenedUrls);
}

/** Every window as the main process sees it, and whether its page still has the test link. */
function openWindows(electronApp: ElectronApplication): Promise<{ url: string; hasTestLink: boolean }[]> {
  return electronApp.evaluate(({ BrowserWindow }) =>
    Promise.all(
      BrowserWindow.getAllWindows().map(async ({ webContents }) => ({
        url: webContents.getURL(),
        hasTestLink: (await webContents.executeJavaScript(
          `document.querySelector("#in-app-test-link") !== null`,
        )) as boolean,
      })),
    ),
  );
}

async function addInAppLink(page: Page): Promise<void> {
  await page.evaluate(() => {
    const link = document.createElement("a");
    link.id = "in-app-test-link";
    link.href = "/folders";
    link.textContent = "In-app test link";
    link.style.cssText = "position:fixed;top:0;left:0;z-index:9999";
    document.body.append(link);
  });
}

test.beforeEach(async ({ electronApp, mainWindow }) => {
  await recordOpenedUrls(electronApp);
  await waitForStoredSettings(mainWindow);
});

test.describe("Links and the app window", () => {
  test("a license link opens in the default browser, not in a second window", async ({
    electronApp,
    mainWindow,
  }) => {
    await sidebarButton(mainWindow, "Settings").click();
    await mainWindow.getByRole("button", { name: "AI models & licenses" }).click();
    const link = mainWindow.getByRole("dialog", { name: "AI models and licenses" }).getByRole("link").first();
    const licenseUrl = await link.evaluate((element) => (element as HTMLAnchorElement).href);
    await link.click();

    await expect.poll(() => openedUrls(electronApp)).toEqual([licenseUrl]);
    expect(electronApp.windows()).toHaveLength(1);
  });

  test("an in-app link neither leaves the page nor opens a window or the browser", async ({
    electronApp,
    mainWindow,
  }) => {
    await addInAppLink(mainWindow);
    const windowsBefore = await openWindows(electronApp);
    expect(windowsBefore).toEqual([{ url: mainWindow.url(), hasTestLink: true }]);
    const link = mainWindow.getByRole("link", { name: "In-app test link" });

    await link.click({ modifiers: ["ControlOrMeta"] });
    // Playwright never sees the end of the navigation that the app blocks, and page calls then time
    // out. So this click comes last, does not wait, and the main process answers the rest.
    await link.click({ noWaitAfter: true });
    // Time for a wrong navigation or window to show up.
    await mainWindow.waitForTimeout(500);

    expect(await openWindows(electronApp)).toEqual(windowsBefore);
    expect(await openedUrls(electronApp)).toEqual([]);
  });

  test("the page can still reload itself", async ({ mainWindow }) => {
    await mainWindow.evaluate(() => {
      document.documentElement.dataset.beforeReload = "yes";
    });
    await mainWindow.evaluate(() => {
      window.location.reload();
    });

    await expect(mainWindow.locator("html[data-before-reload]")).toHaveCount(0);
    await expect(mainDesktopSidebar(mainWindow)).toBeVisible();
  });
});
