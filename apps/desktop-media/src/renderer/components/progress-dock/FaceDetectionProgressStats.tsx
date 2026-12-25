import { Camera, Video } from "lucide-react";
import type { ReactElement } from "react";
import type { JobView } from "../../../shared/pipeline-types";
import {
  faceDetectionStatGroups,
  formatFaceDetectionGroupText,
  type FaceDetectionStatGroup,
} from "../../lib/face-detection-progress-stats";
import { progressClauseSeparator } from "../../lib/progress-stats-format";
import { buildPipelineQueueStatsText, faceDetectionExtraClauses } from "../../lib/pipeline-queue-progress-stats";
import { ProgressClause, ProgressClauseDivider, ProgressClauseText } from "./ProgressClauseText";

export function FaceDetectionProgressStats({ job }: { job: JobView }): ReactElement {
  const groups = faceDetectionStatGroups(job.progress.details);
  if (!groups.images && !groups.videos) {
    return <ProgressClauseText text={buildPipelineQueueStatsText(job)} />;
  }
  const extraClauses = faceDetectionExtraClauses(job);
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center">
      <span>Processed:</span>
      {groups.images ? <StatGroup icon="image" group={groups.images} /> : null}
      {groups.images && groups.videos ? <ProgressClauseDivider /> : null}
      {groups.videos ? <StatGroup icon="video" group={groups.videos} leading={!groups.images} /> : null}
      {extraClauses.map((clause) => (
        <span key={clause} className="inline-flex items-center">
          <ProgressClauseDivider />
          <ProgressClause text={clause} />
        </span>
      ))}
    </span>
  );
}

function StatGroup({
  icon,
  group,
  leading = false,
}: {
  icon: "image" | "video";
  group: FaceDetectionStatGroup;
  leading?: boolean;
}): ReactElement {
  const text = formatFaceDetectionGroupText(group);
  if (icon === "image") {
    return (
      <span className="ml-2 inline-flex items-center gap-1">
        <Camera size={14} aria-hidden="true" />
        <ProgressClauseText text={text} />
      </span>
    );
  }
  const splitAt = text.indexOf(progressClauseSeparator);
  const ratio = splitAt >= 0 ? text.slice(0, splitAt) : text;
  const withFaces = splitAt >= 0 ? text.slice(splitAt + progressClauseSeparator.length) : "";
  return (
    <span className={leading ? "ml-2 inline-flex items-center gap-1" : "inline-flex items-center gap-1"}>
      <span>{ratio}</span>
      <Video size={14} aria-hidden="true" />
      {withFaces ? (
        <>
          <ProgressClauseDivider />
          <span>{withFaces}</span>
        </>
      ) : null}
    </span>
  );
}
