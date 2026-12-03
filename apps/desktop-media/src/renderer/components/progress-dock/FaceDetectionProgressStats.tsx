import { Camera, Video } from "lucide-react";
import type { ReactElement } from "react";
import type { JobView } from "../../../shared/pipeline-types";
import {
  faceDetectionStatGroups,
  formatFaceDetectionGroupText,
  type FaceDetectionStatGroup,
} from "../../lib/face-detection-progress-stats";
import { buildPipelineQueueStatsText, faceDetectionExtraClauses } from "../../lib/pipeline-queue-progress-stats";

export function FaceDetectionProgressStats({ job }: { job: JobView }): ReactElement {
  const groups = faceDetectionStatGroups(job.progress.details);
  if (!groups.images && !groups.videos) {
    return <span>{buildPipelineQueueStatsText(job)}</span>;
  }
  const extraClauses = faceDetectionExtraClauses(job);
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center">
      <span>Processed:</span>
      {groups.images ? <StatGroup icon="image" group={groups.images} /> : null}
      {groups.images && groups.videos ? <SectionDivider /> : null}
      {groups.videos ? <StatGroup icon="video" group={groups.videos} leading={!groups.images} /> : null}
      {extraClauses.map((clause) => (
        <span key={clause} className="inline-flex items-center">
          <SectionDivider />
          <span>{clause}</span>
        </span>
      ))}
    </span>
  );
}

function SectionDivider(): ReactElement {
  return (
    <span className="px-2 text-muted-foreground" aria-hidden="true">
      |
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
        <span>{text}</span>
      </span>
    );
  }
  const commaAt = text.indexOf(",");
  const ratio = commaAt >= 0 ? text.slice(0, commaAt) : text;
  const withFaces = commaAt >= 0 ? text.slice(commaAt) : "";
  return (
    <span className={leading ? "ml-2 inline-flex items-center gap-1" : "inline-flex items-center gap-1"}>
      <span>{ratio}</span>
      <Video size={14} aria-hidden="true" />
      {withFaces ? <span>{withFaces}</span> : null}
    </span>
  );
}
