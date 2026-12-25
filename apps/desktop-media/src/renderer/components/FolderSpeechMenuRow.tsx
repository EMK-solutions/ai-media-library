import { useState, type ReactElement } from "react";
import { ChevronRight, Play } from "lucide-react";
import { cn } from "../lib/cn";
import { enqueueSpeechRun, readSpeechModelGaps, speechPlayNeedsDownloadConfirm } from "../lib/speech-run-enqueue";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import {
  analysisMenuCheckboxClass,
  analysisMenuOptionClass,
  analysisMenuOptionsClass,
  analysisMenuRowClass,
  analysisMenuRowLabelClass,
  analysisMenuRunButtonClass,
} from "./folder-analysis-menu-classes";
import { requestSpeechMenuDownload } from "./folder-ai-summary/speech-menu-download-host";
import { POPOVER_MENU_ICON_SIZE, PopoverMenuCheckbox, PopoverMenuItem, PopoverMenuLabel } from "./popover-menu";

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
      className={analysisMenuRunButtonClass()}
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
      <label className={analysisMenuOptionClass}>
        <span>Include sub-folders</span>
        <input
          type="checkbox"
          className={analysisMenuCheckboxClass}
          checked={includeSubfolders}
          onChange={(event) => setIncludeSubfolders(event.target.checked)}
        />
      </label>
      <label className={analysisMenuOptionClass}>
        <span>Override existing</span>
        <input
          type="checkbox"
          className={analysisMenuCheckboxClass}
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
      <div className={analysisMenuRowClass}>
        <button type="button" className={analysisMenuRowLabelClass} onClick={() => setOpen((value) => !value)}>
          <ChevronRight size={14} className={cn("shrink-0 transition-transform", open && "rotate-90")} aria-hidden="true" />
          {SPEECH_MENU_LABEL}
        </button>
        {playButton}
      </div>
      {open ? (
        <div className={analysisMenuOptionsClass}>{options}</div>
      ) : null}
    </>
  );
}
