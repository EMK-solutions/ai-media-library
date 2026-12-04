/** Which media a face-detection run should include. */
export type FaceDetectionMediaScope = "images" | "both" | "videos";

export interface FaceDetectionRunScope {
  includeImages?: boolean;
  includeVideos?: boolean;
}

export function faceDetectionRunScopeFromMenu(scope: FaceDetectionMediaScope): FaceDetectionRunScope {
  return {
    includeImages: scope !== "videos",
    includeVideos: scope !== "images",
  };
}
