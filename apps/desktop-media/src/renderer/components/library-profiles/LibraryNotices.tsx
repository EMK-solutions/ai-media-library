import { useEffect, useState, type ReactElement } from "react";
import { X } from "lucide-react";
import type { LibraryNotice } from "../../../shared/library-profile-ipc";
import { useDesktopStore } from "../../stores/desktop-store";
import { buttonClass } from "../ui/button-class";
import { Notice } from "../ui/notice";
import { LIBRARY_TEXT } from "./library-text";

const NOTICE_TEXT: Record<LibraryNotice, string> = {
  "list-from-backup": LIBRARY_TEXT.listFromBackup,
  "settings-damaged": LIBRARY_TEXT.settingsDamaged,
  "folders-damaged": LIBRARY_TEXT.foldersDamaged,
  "folders-not-saved": LIBRARY_TEXT.foldersNotSaved,
};

/** Asks again after the settings were read and after each save, because a notice can start then. */
function useLibraryNotices(): LibraryNotice[] {
  const hydrated = useDesktopStore((state) => state.persistedSettingsHydrated);
  const [notices, setNotices] = useState<LibraryNotice[]>([]);

  useEffect(() => {
    let active = true;
    const load = async (): Promise<void> => {
      try {
        const answer = await window.desktopApi.libraryProfiles.getNotices();
        if (active) setNotices(answer);
      } catch {
        // The notices stay as they are.
      }
    };
    void load();
    const unsubscribe = window.desktopApi.onSettingsSaved(() => void load());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [hydrated]);

  return notices;
}

/** What the user has to know about the settings and the files of the open library, above every section. */
export function LibraryNotices(): ReactElement | null {
  const notices = useLibraryNotices();
  // Nothing is saved until the stored settings are in the store, see `useDesktopSettingsPersistence`.
  const settingsNotRead = useDesktopStore((state) => state.settingsReadFailed && !state.persistedSettingsHydrated);
  // "folders-not-saved" cannot be closed: every folder change made from now on is lost.
  const [closed, setClosed] = useState<readonly LibraryNotice[]>([]);
  const shown = notices.filter((notice) => !closed.includes(notice));
  if (shown.length === 0 && !settingsNotRead) return null;

  return (
    <div className="flex shrink-0 flex-col gap-2 px-4 pt-3">
      {settingsNotRead ? (
        <div role="status">
          <Notice tone="attention">{LIBRARY_TEXT.settingsNotRead}</Notice>
        </div>
      ) : null}
      {shown.map((notice) => (
        <div key={notice} role="status">
          <Notice
            tone="attention"
            action={
              notice === "folders-not-saved" ? undefined : (
                <button
                  type="button"
                  aria-label={LIBRARY_TEXT.closeMessage}
                  title={LIBRARY_TEXT.closeMessage}
                  onClick={() => setClosed((before) => [...before, notice])}
                  // Negative margin: the button must not make the box taller than its text.
                  className={buttonClass({ variant: "ghost", size: "iconSm", className: "-my-0.5" })}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )
            }
          >
            {NOTICE_TEXT[notice]}
          </Notice>
        </div>
      ))}
    </div>
  );
}
