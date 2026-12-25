import path from "node:path";
import type { ElectronApplication } from "@playwright/test";
import {
  IPC_CHANNELS,
  type ClusterPersonCentroidMatchStats,
  type FaceClusterFaceInfo,
  type FaceClusterInfo,
  type SimilarFaceSearchResult,
  type TaggedFaceInfo,
} from "../../src/shared/ipc";
import { FACE_PHOTO } from "./mock-library-content";
import type { VisualLibrary } from "./visual-library";
import { PEOPLE } from "./visual-library-steps";

const FACE_IDS = Array.from({ length: 6 }, (_, index) => `visual-face-${index}`);

/** Two groups of untagged faces, one with a suggested person, and the faces of the first person. */
export async function mockFaces(electronApp: ElectronApplication, library: VisualLibrary): Promise<void> {
  const face = (faceInstanceId: string): FaceClusterFaceInfo => ({
    faceInstanceId,
    sourcePath: path.join(library.done, FACE_PHOTO),
    bboxX: 2660,
    bboxY: 720,
    bboxWidth: 760,
    bboxHeight: 1010,
    imageWidth: 5131,
    imageHeight: 3379,
  });
  const clusters: FaceClusterInfo[] = [
    { clusterId: "visual-group-0", representativeFace: face(FACE_IDS[0]!), memberCount: 6 },
    { clusterId: "visual-group-1", representativeFace: face(FACE_IDS[1]!), memberCount: 3 },
  ];
  const person = PEOPLE[0]!;
  const stats: ClusterPersonCentroidMatchStats = { memberCount: 6, matchingCount: 4, midBandCount: 1, belowMidCount: 1 };
  const tagged: TaggedFaceInfo[] = FACE_IDS.map((id) => ({
    ...face(id),
    mediaItemId: `${id}-photo`,
    confidence: 0.97,
  }));
  const similar: SimilarFaceSearchResult[] = FACE_IDS.map((id, index) => ({
    ...face(`${id}-similar`),
    mediaItemId: `${id}-similar-photo`,
    tagId: null,
    tagLabel: null,
    score: 0.9 - index * 0.05,
  }));
  const results: Record<string, unknown> = {
    [IPC_CHANNELS.getFaceClusters]: { clusters, totalCount: clusters.length },
    [IPC_CHANNELS.getFaceClusteringStats]: { readyUntaggedFaceCount: 9, ungroupedReadyUntaggedFaceCount: 0 },
    [IPC_CHANNELS.listPersonTags]: PEOPLE,
    [IPC_CHANNELS.listClusterFaceIds]: FACE_IDS,
    [IPC_CHANNELS.getFaceInfoByIds]: Object.fromEntries(FACE_IDS.map((id) => [id, face(id)])),
    [IPC_CHANNELS.getFaceToPersonCentroidSimilarities]: Object.fromEntries(
      FACE_IDS.map((id, index) => [id, 0.82 - index * 0.06]),
    ),
    [IPC_CHANNELS.suggestPersonTagsForClusters]: {
      "visual-group-0": { tagId: person.id, tagLabel: person.label, score: 0.82, sampleCount: 6 },
      "visual-group-1": null,
    },
    [IPC_CHANNELS.getClusterPersonMatchStatsBatch]: { "visual-group-0": stats },
    [IPC_CHANNELS.listFacesForPerson]: tagged,
    [IPC_CHANNELS.findPersonMatches]: similar,
  };
  await electronApp.evaluate(({ ipcMain }, entries) => {
    for (const [channel, result] of Object.entries(entries)) {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, () => result);
    }
  }, results);
}
