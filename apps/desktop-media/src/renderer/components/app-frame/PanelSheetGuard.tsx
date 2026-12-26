import { useEffect } from "react";
import { useSidebar } from "@emk/app-nav/ui/sidebar";
import { useDesktopStore } from "../../stores/desktop-store";
import { useIsSpeechMenuDownloadAsked } from "../folder-ai-summary/speech-menu-download-host";

/**
 * In a narrow window the panel is a modal sheet, and nothing outside it takes clicks or focus. So the sheet closes
 * when a dialog is asked for from it, and Ctrl+B cannot open it over a dialog. The app shows the dialog once
 * `onSheetOpenChange` reports the closed sheet.
 */
export function PanelSheetGuard({ onSheetOpenChange }: { onSheetOpenChange: (open: boolean) => void }): null {
  const { openMobile, setOpenMobile } = useSidebar();
  const storeDialogAsked = useDesktopStore(
    (state) => state.removeFolderDialog !== null || state.libraryProfiles.dialog !== null,
  );
  const downloadAsked = useIsSpeechMenuDownloadAsked();
  const dialogAsked = storeDialogAsked || downloadAsked;

  // An effect, because the sheet gives the focus free only after the render that closes it.
  useEffect(() => {
    // Not reported: a dialog that is already shown would go away for a moment and lose its input.
    if (dialogAsked && openMobile) setOpenMobile(false);
    else onSheetOpenChange(openMobile);
  }, [dialogAsked, onSheetOpenChange, openMobile, setOpenMobile]);

  return null;
}
