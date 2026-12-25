import type { PhotoPendingFolderIconTint } from "../../shared/ipc";

/** Lucide `Square` color (Tailwind class) for sidebar folder icon. */
export function photoPendingTintToSquareClass(tint: PhotoPendingFolderIconTint): string {
  switch (tint) {
    case "red":
      return "text-destructive";
    case "amber":
      return "text-warning";
    case "green":
      return "text-success";
    default:
      return "text-warning";
  }
}
