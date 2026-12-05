import { AudioLines } from "lucide-react";
import { useState, type ReactElement } from "react";
import { AppSlideDialog } from "../guided-content/app-slide-dialog";
import { GuidedContentBlockView } from "../guided-content/guided-content-block";
import { getGuidedSlideConfig, GUIDED_SLIDE_IDS } from "../onboarding/guided-slide-catalog";

const SPEECH_INFO_SLIDES = [
  getGuidedSlideConfig(GUIDED_SLIDE_IDS.videoSpeechToText, "product-welcome"),
];

export function SpeechModelDownloadDialog({
  speechMissing,
  offerTextEmbed,
  excludeTextEmbedByDefault,
  onCancel,
  onConfirm,
}: {
  speechMissing: boolean;
  offerTextEmbed: boolean;
  excludeTextEmbedByDefault: boolean;
  onCancel: () => void;
  onConfirm: (excludeTextEmbed: boolean) => void;
}): ReactElement {
  const [excludeTextEmbed, setExcludeTextEmbed] = useState(excludeTextEmbedByDefault);
  const showSkip = offerTextEmbed && speechMissing;
  const includeTextEmbed = offerTextEmbed && (!showSkip || !excludeTextEmbed);
  const willDownload = speechMissing || includeTextEmbed;
  return (
    <AppSlideDialog
      title="Download models for video speech?"
      icon={AudioLines}
      onClose={onCancel}
      infoSlides={SPEECH_INFO_SLIDES}
      actions={[
        {
          label: willDownload ? "Download" : "Continue",
          variant: "primary",
          onClick: () => onConfirm(showSkip && excludeTextEmbed),
        },
        { label: "Cancel", onClick: onCancel },
        { label: "More info", opensInfo: true },
      ]}
    >
      {speechMissing ? (
        <GuidedContentBlockView
          title="Speech to text"
          body="Writes down what is said in the video, on this computer. About 600 MB."
        />
      ) : null}
      {offerTextEmbed ? (
        <GuidedContentBlockView
          title="Search embedding"
          body="Lets you find that video by the words that were spoken, in that language. About 600 MB."
        />
      ) : null}
      {showSkip ? (
        <label className="flex cursor-pointer items-center gap-3 text-lg text-foreground">
          <input
            type="checkbox"
            className="h-5 w-5 cursor-pointer accent-primary"
            checked={excludeTextEmbed}
            onChange={(event) => setExcludeTextEmbed(event.target.checked)}
          />
          Skip search embedding
        </label>
      ) : null}
    </AppSlideDialog>
  );
}
