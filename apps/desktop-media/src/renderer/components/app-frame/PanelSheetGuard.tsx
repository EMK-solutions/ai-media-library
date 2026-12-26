import { useEffect } from "react";
import { useSidebar } from "@emk/app-nav/ui/sidebar";
import { useDesktopStore } from "../../stores/desktop-store";
import { useIsSpeechMenuDownloadAsked } from "../folder-ai-summary/speech-menu-download-host";

/**
 * In a narrow window the panel is a modal sheet, and nothing outside it takes clicks or focus. So the sheet closes
 * when a dialog is asked for from it. The app shows the dialog once `onSheetOpenChange` reports the closed sheet.
 */
export function PanelSheetGuard({ onSheetOpenChange }: { onSheetOpenChange: (open: boolean) => void }): null {
  const { openMobile, setOpenMobile } = useSidebar();
  const storeDialogAsked = useDesktopStore(
    (state) => state.removeFolderDialog !== null || state.libraryProfiles.dialog !== null,
  );
  const downloadAsked = useIsSpeechMenuDownloadAsked();
  const dialogAsked = storeDialogAsked || downloadAsked;

  useEffect(() => {
    if (dialogAsked) setOpenMobile(false);
  }, [dialogAsked, setOpenMobile]);

  // An effect, because the sheet gives the focus free only after the render that closes it.
  useEffect(() => onSheetOpenChange(openMobile), [onSheetOpenChange, openMobile]);

  return null;
}
