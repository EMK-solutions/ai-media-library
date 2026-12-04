import { Camera, Video } from "lucide-react";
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
import type { SummaryMetricGridItem } from "./SummaryMetricGrid";
import { SummaryStatusGlyph } from "./SummaryStatusGlyph";
import { SummaryStatusLines } from "./SummaryStatusLines";
import { statusTone, toneText } from "./summary-card-formatters";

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

function completedCaption(pipeline: FolderAiPipelineCounts): string | undefined {
  const tone = statusTone(pipeline);
  if (tone === "amber" && pipeline.totalImages > 0 && pipeline.doneCount > 0) {
    return formatGroupedInt(pipeline.doneCount);
  }
  return undefined;
}

/** Photo mark shown above the image status, in that column's color. */
export function FaceImageStatusMark({ pipeline }: { pipeline: FolderAiPipelineCounts }): ReactElement {
  return (
    <Camera size={28} className={toneText(statusTone(pipeline))} aria-hidden="true" />
  );
}

function KindDetails({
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
  return (
    <div className="flex min-w-0 flex-col items-start" role="group" aria-label={label}>
      <span className="mb-2 flex h-7 items-center text-sm font-medium text-foreground">{label}</span>
      {pipeline.totalImages <= 0 ? (
        <span className="text-muted-foreground" title={dashTitle}>
          {FACE_KIND_ABSENT_MARK}
        </span>
      ) : (
        <SummaryStatusLines pipeline={pipeline} extraItems={extraItems} tone={statusTone(pipeline)} fitContent />
      )}
    </div>
  );
}

function VideoStatusColumn({ pipeline }: { pipeline: FolderAiPipelineCounts }): ReactElement {
  const caption = completedCaption(pipeline);
  return (
    <div className="flex flex-col items-center gap-1" role="group" aria-label="Video status">
      <Video size={28} className={toneText(statusTone(pipeline))} aria-hidden="true" />
      <SummaryStatusGlyph pipeline={pipeline} />
      {caption != null ? (
        <div className="max-w-[220px] text-center text-xs leading-tight text-muted-foreground">{caption}</div>
      ) : null}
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
    <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-6">
      <KindDetails
        label={UI_TEXT.folderAiSummaryColumnImages}
        pipeline={kinds.images}
        extraItems={extraItems(kinds.images)}
      />
      <VideoStatusColumn pipeline={videos} />
      <KindDetails
        label={UI_TEXT.folderAiSummaryColumnVideos}
        pipeline={videos}
        extraItems={extraItems(videos)}
        dashTitle={videoDashTitle}
      />
    </div>
  );
}
