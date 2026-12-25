/** How the folder dashboard looks. Both layouts show the same numbers and offer the same actions. */
export const FOLDER_DASHBOARD_LAYOUTS = ["compact", "classic"] as const;

export type FolderDashboardLayout = (typeof FOLDER_DASHBOARD_LAYOUTS)[number];

export const DEFAULT_FOLDER_DASHBOARD_LAYOUT: FolderDashboardLayout = "compact";

export function sanitizeFolderDashboardLayout(value: unknown): FolderDashboardLayout {
  return FOLDER_DASHBOARD_LAYOUTS.find((layout) => layout === value) ?? DEFAULT_FOLDER_DASHBOARD_LAYOUT;
}
