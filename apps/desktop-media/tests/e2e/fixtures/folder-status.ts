import { expect, type Locator, type Page } from "@playwright/test";
import { mainDesktopSidebar } from "./desktop-sidebar";

const JOB_NAMES = [
  "AI search index",
  "Face detection",
  "Image analysis",
  "Rotation",
  "Speech to text",
  "Geo-location",
] as const;

export type FolderStatusJobName = (typeof JOB_NAMES)[number];

/** Chooses the jobs that count toward the folder status in Settings, as a user does, then shows the folders again. */
export async function setFolderStatusJobs(page: Page, names: readonly FolderStatusJobName[]): Promise<void> {
  await page.getByRole("navigation").getByText("Settings", { exact: true }).click();
  const settings = page.locator("main.main-panel");
  const jobs = settings.getByRole("group", { name: "Counts toward folder status" });
  if (!(await jobs.isVisible())) {
    await settings.getByText("Folder scanning, file metadata and Geo-location", { exact: true }).click();
  }
  for (const name of JOB_NAMES) {
    await jobs.getByRole("checkbox", { name, exact: true }).setChecked(names.includes(name));
  }
  await expect(jobs.getByRole("checkbox", { checked: true })).toHaveCount(names.length);
  await page.getByRole("navigation").getByRole("button", { name: "Folders", exact: true }).click();
}

/** The status icon in the row of a folder. Without a selected job there is none. */
export function folderStatusMark(page: Page, folderName: string): Locator {
  return mainDesktopSidebar(page)
    .getByRole("button", { name: folderName, exact: true })
    .locator("[data-folder-status]");
}
