import type { ReactElement } from "react";
import type { FolderAiCoverageReport, FolderAiPipelineCounts } from "../../../shared/ipc";
import {
  EMPTY_FACE_PIPELINE,
  FACE_KIND_ABSENT_MARK,
  resolveFaceKinds,
  showImageFaceDetails,
  videoFaceDashIsOff,
} from "../../lib/face-kind-coverage";
import { formatCoveragePercent, formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryMetricGridItem } from "./SummaryMetricGrid";
import { SummaryStatusLines } from "./SummaryStatusLines";
import { statusTone } from "./summary-card-formatters";

function imageFaceExtraItems(images: FolderAiPipelineCounts): SummaryMetricGridItem[] {
  if (!showImageFaceDetails(images)) return [];
  const total = images.totalImages;
  const withFaces = images.imagesWithFacesCount ?? 0;
  const tagged = images.imagesWithTaggedFacesCount ?? 0;
  const suggested = images.imagesWithSuggestedFacesCount ?? 0;
  return [
    {
      label: "With faces",
      value: `${formatCoveragePercent(withFaces, total)} (${formatGroupedInt(withFaces)})`,
    },
    {
      label: "With tagged faces",
      value: `${formatCoveragePercent(tagged, total)} (${formatGroupedInt(tagged)})`,
    },
    {
      label: "With suggested matches",
      value: `${formatCoveragePercent(suggested, total)} (${formatGroupedInt(suggested)})`,
    },
  ];
}

function KindLine({
  label,
  pipeline,
  extraItems,
  dashTitle,
}: {
  label: string;
  pipeline: FolderAiPipelineCounts;
  extraItems?: SummaryMetricGridItem[];
  dashTitle?: string;
}): ReactElement {
  if (pipeline.totalImages <= 0) {
    return (
      <div className="inline-grid grid-cols-[max-content_auto] items-baseline gap-x-3 text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-muted-foreground" title={dashTitle}>
          {FACE_KIND_ABSENT_MARK}
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <SummaryStatusLines
        pipeline={pipeline}
        extraItems={extraItems}
        tone={statusTone(pipeline)}
        fitContent
      />
    </div>
  );
}

export function FaceDetectionKindLines({
  coverage,
  videoFileCount,
}: {
  coverage: FolderAiCoverageReport;
  videoFileCount: number;
}): ReactElement {
  const kinds = resolveFaceKinds(coverage);
  const videos = kinds.videosInScope ? kinds.videos : EMPTY_FACE_PIPELINE;
  const videoDashTitle = videoFaceDashIsOff(kinds, videoFileCount) ? UI_TEXT.folderAiSummaryFaceVideosOff : undefined;
  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-4">
      <div className="min-w-[16rem] flex-1 basis-[16rem]">
        <KindLine
          label={UI_TEXT.folderAiSummaryColumnImages}
          pipeline={kinds.images}
          extraItems={imageFaceExtraItems(kinds.images)}
        />
      </div>
      <div className="min-w-[16rem] flex-1 basis-[16rem]">
        <KindLine label={UI_TEXT.folderAiSummaryColumnVideos} pipeline={videos} dashTitle={videoDashTitle} />
      </div>
    </div>
  );
}
