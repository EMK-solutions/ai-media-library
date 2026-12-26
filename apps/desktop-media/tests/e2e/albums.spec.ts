import { test, expect } from "../e2e/fixtures/app-fixture";
import { mainPanel as pagePanel, pageBar, pageTitle, sidebarButton } from "./fixtures/desktop-sidebar";

test.describe("Albums", () => {
  test("creates an album and opens its detail view", async ({ mainWindow }) => {
    const albumTitle = `E2E Album ${Date.now()}`;

    await sidebarButton(mainWindow, "Albums").click();
    const mainPanel = pagePanel(mainWindow);
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();

    // Empty library: inline title field + Create (no separate "Create album" button).
    await mainPanel.getByPlaceholder("New album title").fill(albumTitle);
    await mainPanel.getByRole("button", { name: "Create", exact: true }).click();

    await expect(pageTitle(mainWindow, albumTitle)).toBeVisible();
    await expect(mainPanel.getByText("This album is empty.")).toBeVisible();

    await pageBar(mainWindow).getByRole("button", { name: "Back to albums" }).click();
    await expect(mainPanel.getByRole("button", { name: albumTitle })).toBeVisible();
  });
});
