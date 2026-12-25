import { Camera, Video } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import type { FolderAiCoverageReport, FolderAiPipelineCounts, SummaryCardDetailLevel } from "../../../shared/ipc";
import {
  EMPTY_FACE_PIPELINE,
  FACE_KIND_ABSENT_MARK,
  resolveFaceKinds,
  showImageFaceDetails,
  videoFaceDashIsOff,
} from "../../lib/face-kind-coverage";
import { formatCoveragePercent, formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import { pipelineWorkStatus, workStatusLabel } from "../../lib/work-status";
import { ProgressBar } from "../ui/progress-bar";
import type { SummaryMetricGridItem } from "./SummaryMetricGrid";
import { SummaryStatusLines } from "./SummaryStatusLines";
import { WorkStatusWord } from "./WorkStatusWord";

function faceKindExtraItems(pipeline: FolderAiPipelineCounts): SummaryMetricGridItem[] {
  if (!showImageFaceDetails(pipeline)) return [];
  const total = pipeline.totalImages;
  const withFaces = pipeline.imagesWithFacesCount ?? 0;
  const tagged = pipeline.imagesWithTaggedFacesCount ?? 0;
  const suggested = pipeline.imagesWithSuggestedFacesCount ?? 0;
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

function KindColumn({
  icon: Icon,
  label,
  pipeline,
  extraItems,
  dashTitle,
}: {
  icon: LucideIcon;
  label: string;
  pipeline: FolderAiPipelineCounts;
  extraItems?: SummaryMetricGridItem[];
  dashTitle?: string;
}): ReactElement {
  const status = pipelineWorkStatus(pipeline);
  const processed = Math.min(pipeline.doneCount + pipeline.failedCount, pipeline.totalImages);
  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-label={label}>
      <div className="flex items-center gap-2">
        <Icon size={16} className="shrink-0" aria-hidden="true" />
        <span className="text-sm font-medium text-foreground">{label}</span>
        {status === "empty" ? null : (
          <WorkStatusWord
            status={status}
            label={workStatusLabel(status, { percent: formatCoveragePercent(processed, pipeline.totalImages) })}
            failedCount={pipeline.failedCount}
          />
        )}
      </div>
      {status === "empty" ? (
        <span title={dashTitle}>{FACE_KIND_ABSENT_MARK}</span>
      ) : (
        <>
          <ProgressBar
            percent={(processed / pipeline.totalImages) * 100}
            label={`${label} progress`}
            status={status}
          />
          <SummaryStatusLines pipeline={pipeline} extraItems={extraItems} status={status} />
        </>
      )}
    </div>
  );
}

export function FaceDetectionKindLines({
  coverage,
  videoFileCount,
  detailLevel = "details",
}: {
  coverage: FolderAiCoverageReport;
  videoFileCount: number;
  detailLevel?: SummaryCardDetailLevel;
}): ReactElement {
  const kinds = resolveFaceKinds(coverage);
  const videos = kinds.videosInScope ? kinds.videos : EMPTY_FACE_PIPELINE;
  const videoDashTitle = videoFaceDashIsOff(kinds, videoFileCount) ? UI_TEXT.folderAiSummaryFaceVideosOff : undefined;
  const extraItems = (pipeline: FolderAiPipelineCounts): SummaryMetricGridItem[] | undefined =>
    detailLevel === "details" ? faceKindExtraItems(pipeline) : undefined;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] items-start gap-x-8 gap-y-4">
      <KindColumn
        icon={Camera}
        label={UI_TEXT.folderAiSummaryColumnImages}
        pipeline={kinds.images}
        extraItems={extraItems(kinds.images)}
      />
      <KindColumn
        icon={Video}
        label={UI_TEXT.folderAiSummaryColumnVideos}
        pipeline={videos}
        extraItems={extraItems(videos)}
        dashTitle={videoDashTitle}
      />
    </div>
  );
}
