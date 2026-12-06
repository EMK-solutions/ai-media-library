import { useState, type ReactElement } from "react";
import { ChevronRight, Play } from "lucide-react";
import { cn } from "../lib/cn";
import { enqueueSpeechRun, readSpeechModelGaps, speechPlayNeedsDownloadConfirm } from "../lib/speech-run-enqueue";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import { requestSpeechMenuDownload } from "./folder-ai-summary/speech-menu-download-host";
import { POPOVER_MENU_ICON_SIZE, PopoverMenuCheckbox, PopoverMenuItem, PopoverMenuLabel } from "./popover-menu";

const playBtnClass =
  "inline-flex items-center gap-1 rounded-md border border-border bg-transparent px-1.5 py-1 text-muted-foreground shadow-none transition-colors duration-150 hover:border-indigo-500 hover:bg-[#1e2a40] disabled:cursor-not-allowed disabled:opacity-40";

interface SpeechDownloadPrompt {
  speechMissing: boolean;
  offerTextEmbed: boolean;
  excludeTextEmbedByDefault: boolean;
}

export const SPEECH_MENU_LABEL = "Video speech to text";
const START_SPEECH_TITLE = "Start video speech to text";

export function FolderSpeechMenuRow({
  targetFolderPath,
  onDismiss,
  presentation = "accordion",
}: {
  targetFolderPath: string | null;
  onDismiss?: () => void;
  /** `page` shows the run control and options without an accordion header. */
  presentation?: "accordion" | "page";
}): ReactElement {
  const speechSettings = useDesktopStore((state) => state.speechAnalysisSettings);
  const updateSpeechSetting = useDesktopStore((state) => state.updateSpeechAnalysisSetting);
  const [open, setOpen] = useState(false);
  const [includeSubfolders, setIncludeSubfolders] = useState(true);
  const [overrideExisting, setOverrideExisting] = useState(false);

  const start = async (download: SpeechDownloadPrompt | null, excludeTextEmbed: boolean): Promise<void> => {
    if (!targetFolderPath) return;
    const indexForSearch = download?.offerTextEmbed ? !excludeTextEmbed : speechSettings.indexForSearch;
    if (download) updateSpeechSetting("enabled", true);
    if (download?.offerTextEmbed) updateSpeechSetting("indexForSearch", indexForSearch);
    await enqueueSpeechRun({
      folderPath: targetFolderPath,
      recursive: includeSubfolders,
      overrideExisting,
      downloadSpeechModel: download?.speechMissing === true,
      downloadTextModel: download?.offerTextEmbed === true && !excludeTextEmbed,
      indexForSearch,
      speechSettings,
    });
    onDismiss?.();
  };

  const playSpeech = (): void => {
    if (!targetFolderPath) return;
    void readSpeechModelGaps().then((gaps) => {
      if (!speechPlayNeedsDownloadConfirm(speechSettings.enabled, gaps)) {
        if (!speechSettings.enabled) updateSpeechSetting("enabled", true);
        void start(null, false);
        return;
      }
      const prompt: SpeechDownloadPrompt = {
        speechMissing: !gaps.speechReady,
        offerTextEmbed: !gaps.textReady,
        excludeTextEmbedByDefault: false,
      };
      requestSpeechMenuDownload({
        ...prompt,
        onConfirm: (excludeTextEmbed) => {
          void start(prompt, excludeTextEmbed);
        },
      });
    });
  };

  const playButton = (
    <button
      type="button"
      className={playBtnClass}
      disabled={!targetFolderPath}
      title={START_SPEECH_TITLE}
      aria-label={START_SPEECH_TITLE}
      onClick={playSpeech}
    >
      <Play size={14} aria-hidden="true" />
    </button>
  );

  const options = (
    <>
      <label className="flex min-h-8 items-center justify-between gap-2">
        <span>Include sub-folders</span>
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={includeSubfolders}
          onChange={(event) => setIncludeSubfolders(event.target.checked)}
        />
      </label>
      <label className="flex min-h-8 items-center justify-between gap-2">
        <span>Override existing</span>
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={overrideExisting}
          onChange={(event) => setOverrideExisting(event.target.checked)}
        />
      </label>
    </>
  );

  if (presentation === "page") {
    return (
      <>
        <PopoverMenuItem
          label={UI_TEXT.folderMenuStart}
          title={START_SPEECH_TITLE}
          disabled={!targetFolderPath}
          onClick={playSpeech}
          icon={<Play size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
        />
        <PopoverMenuLabel>{UI_TEXT.folderMenuSettings}</PopoverMenuLabel>
        <PopoverMenuCheckbox
          label="Include sub-folders"
          checked={includeSubfolders}
          onChange={setIncludeSubfolders}
        />
        <PopoverMenuCheckbox
          label="Override existing"
          checked={overrideExisting}
          onChange={setOverrideExisting}
        />
      </>
    );
  }

  return (
    <>
      <div className="box-border flex min-h-[34px] w-full items-center justify-between gap-2 py-2 pl-2.5 pr-0 text-left text-sm leading-snug">
        <button type="button" className="inline-flex flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left font-inherit text-inherit shadow-none" onClick={() => setOpen((value) => !value)}>
          <ChevronRight size={14} className={cn("shrink-0 transition-transform", open && "rotate-90")} aria-hidden="true" />
          {SPEECH_MENU_LABEL}
        </button>
        {playButton}
      </div>
      {open ? (
        <div className="ml-3 grid gap-1.5 border-l border-border pl-3 text-[13px] text-muted-foreground">{options}</div>
      ) : null}
    </>
  );
}
