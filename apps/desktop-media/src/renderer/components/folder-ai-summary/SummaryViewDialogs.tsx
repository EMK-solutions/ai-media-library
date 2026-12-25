import type { ReactElement } from "react";
import type { FolderAiSummaryDialogsModel } from "../../hooks/use-folder-ai-summary-view-model";
import { UI_TEXT } from "../../lib/ui-text";
import { ConfirmActionDialog } from "../ConfirmActionDialog";
import { PipelineOnboardingModal } from "./PipelineOnboardingModal";
import { SpeechModelDownloadDialog } from "./SpeechModelDownloadDialog";

/** Dialogs that the actions of the dashboard open, the same in every layout. */
export function SummaryViewDialogs({ geo, speech, onboarding }: FolderAiSummaryDialogsModel): ReactElement {
  return (
    <>
      <ConfirmActionDialog
        open={geo.geoDownloadDialogOpen}
        title={UI_TEXT.folderAiSummaryGeoDownloadDialogTitle}
        confirmLabel={UI_TEXT.folderAiSummaryGeoDownloadConfirm}
        cancelLabel="Cancel"
        isBusy={geo.geoDownloadBusy}
        tone="default"
        emphasizeCancel
        onConfirm={() => void geo.confirmGeoDownload()}
        onCancel={geo.cancelGeoDownloadDialog}
      >
        {UI_TEXT.folderAiSummaryGeoDownloadDialogBody}
      </ConfirmActionDialog>

      {speech.speechDownloadPrompt ? (
        <SpeechModelDownloadDialog
          speechMissing={speech.speechDownloadPrompt.speechMissing}
          offerTextEmbed={speech.speechDownloadPrompt.offerTextEmbed}
          excludeTextEmbedByDefault={speech.speechDownloadPrompt.excludeTextEmbedByDefault}
          onCancel={speech.cancelSpeechDownload}
          onConfirm={(excludeTextEmbed) => void speech.confirmSpeechDownload(excludeTextEmbed)}
        />
      ) : null}

      <PipelineOnboardingModal
        open={onboarding.open}
        initialSlideId={onboarding.slideId}
        onClose={onboarding.close}
      />
    </>
  );
}
