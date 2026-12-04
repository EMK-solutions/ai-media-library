import { describe, expect, it } from "vitest";
import { parseEmbeddingVector } from "./person-suggestion-score";

describe("parseEmbeddingVector", () => {
  it("parses a numeric embedding", () => {
    expect(parseEmbeddingVector("[0.1, 0.2]")).toEqual([0.1, 0.2]);
  });

  it("rejects a vector that is not all numbers", () => {
    expect(parseEmbeddingVector("[0.1, \"x\"]")).toBeNull();
    expect(parseEmbeddingVector("not-json")).toBeNull();
  });
});
