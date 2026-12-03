import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FaceForEmbeddingJob } from "./db/face-embeddings";

const generateFaceEmbeddings = vi.fn();
const markFaceEmbeddingStatus = vi.fn();
const upsertFaceEmbedding = vi.fn();

vi.mock("./face-embedding", () => ({
  generateFaceEmbeddings: (...args: unknown[]) => generateFaceEmbeddings(...args),
}));

vi.mock("./db/face-embeddings", () => ({
  markFaceEmbeddingStatus: (...args: unknown[]) => markFaceEmbeddingStatus(...args),
  upsertFaceEmbedding: (...args: unknown[]) => upsertFaceEmbedding(...args),
}));

import { embedFaceEmbeddingJobsByImage } from "./face-embedding-batch";

function face(id: string, sourcePath: string): FaceForEmbeddingJob {
  return {
    faceInstanceId: id,
    mediaItemId: `media-${id}`,
    sourcePath,
    bbox_x: 1,
    bbox_y: 2,
    bbox_width: 10,
    bbox_height: 12,
    landmarks_json: "[]",
  };
}

function embeddingResult(faceCount: number): {
  embeddings: Array<{ face_index: number; vector: number[]; dimension: number }>;
  modelName: string;
  dimension: number;
} {
  return {
    modelName: "w600k_r50",
    dimension: 2,
    embeddings: Array.from({ length: faceCount }, (_, faceIndex) => ({
      face_index: faceIndex,
      vector: [faceIndex, 1],
      dimension: 2,
    })),
  };
}

describe("embedFaceEmbeddingJobsByImage", () => {
  beforeEach(() => {
    generateFaceEmbeddings.mockReset();
    markFaceEmbeddingStatus.mockReset();
    upsertFaceEmbedding.mockReset();
    generateFaceEmbeddings.mockImplementation(async (input: { faces: unknown[] }) => embeddingResult(input.faces.length));
  });

  it("reports one step per image, including several faces on the same image", async () => {
    const progress: Array<{ processedImages: number; totalImages: number }> = [];
    const summary = await embedFaceEmbeddingJobsByImage(
      [face("a", "C:\\photos\\one.jpg"), face("b", "C:\\photos\\one.jpg")],
      undefined,
      (update) => progress.push(update),
    );
    expect(progress).toEqual([{ processedImages: 1, totalImages: 1 }]);
    expect(summary.embedded).toBe(2);
    expect(generateFaceEmbeddings).toHaveBeenCalledTimes(1);
  });

  it("reports each image and skips the next image after abort", async () => {
    const controller = new AbortController();
    const progress: Array<{ processedImages: number; totalImages: number }> = [];
    generateFaceEmbeddings.mockImplementation(async (input: { faces: unknown[] }) => {
      controller.abort();
      return embeddingResult(input.faces.length);
    });
    const summary = await embedFaceEmbeddingJobsByImage(
      [face("a", "C:\\photos\\one.jpg"), face("b", "C:\\photos\\two.jpg")],
      controller.signal,
      (update) => progress.push(update),
    );
    expect(progress).toEqual([{ processedImages: 1, totalImages: 2 }]);
    expect(summary.embedded).toBe(1);
    expect(summary.cancelled).toBe(1);
  });

  it("returns the same summary when no progress callback is provided", async () => {
    const summary = await embedFaceEmbeddingJobsByImage([
      face("a", "C:\\photos\\one.jpg"),
      face("b", "C:\\photos\\two.jpg"),
    ]);
    expect(summary).toMatchObject({ totalFaces: 2, embedded: 2, failed: 0, cancelled: 0 });
  });
});
