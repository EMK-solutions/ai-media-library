import { FOLDER_STATUS_JOBS, type FolderStatusJobId, type FolderStatusProgress } from "../../shared/folder-status";

interface StripJobsArgs {
  /** The jobs that count toward the folder status. */
  jobs: readonly FolderStatusJobId[];
  imagesCount: number;
  videosCount: number;
  /** Face detection also reads video files. */
  facesInVideos: boolean;
  /** Null while the counts are not known. */
  progress: FolderStatusProgress | null;
}

/** The jobs in the status line above the grid: selected, and with files in this folder. */
export function stripJobs({
  jobs,
  imagesCount,
  videosCount,
  facesInVideos,
  progress,
}: StripJobsArgs): FolderStatusJobId[] {
  const hasImages = imagesCount > 0;
  const hasVideos = videosCount > 0;
  const applies: Record<FolderStatusJobId, boolean> = {
    semantic: hasImages,
    face: hasImages || (hasVideos && facesInVideos),
    photo: hasImages,
    rotation: hasImages,
    speech: hasVideos,
    // Only the counts say whether a file has GPS.
    geo: (hasImages || hasVideos) && (progress?.geo?.total ?? 0) > 0,
  };
  return FOLDER_STATUS_JOBS.filter((job) => jobs.includes(job) && applies[job]);
}
