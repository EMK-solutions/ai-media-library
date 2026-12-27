import { describe, expect, it } from "vitest";
import { resolveStarRating, resolveWrittenStarRating, type StoredStarRating } from "./resolve-star-rating";

const file = (starRating: number | null, isReadable = true) => ({ isReadable, starRating });
const app = (starRating: number, fileRating: number | null, review: StoredStarRating["review"] = null): StoredStarRating => ({
  starRating,
  origin: "app",
  fileRating,
  review,
});
const old = (starRating: number | null): StoredStarRating => ({ starRating, origin: null, fileRating: null, review: null });

describe("resolveStarRating", () => {
  it("takes the rating of the file for a new photo, also none", () => {
    expect(resolveStarRating(null, file(3))).toEqual({ starRating: 3, origin: "file", fileRating: 3, review: null });
    expect(resolveStarRating(null, file(null))).toEqual({ starRating: null, origin: "file", fileRating: 0, review: null });
  });

  it.each([
    ["the file has the same rating", app(4, 2, "file-changed"), file(4), null],
    ["the file did not change its rating", app(4, 2), file(2), null],
    ["the file still has the listed rating", app(4, 2, "file-changed"), file(2), "file-changed"],
    ["the file got another rating", app(4, 2), file(3), "file-changed"],
    ["the file was marked as rejected", app(4, 2), file(-1), "file-changed"],
    ["the file lost its rating", app(4, 2, "file-changed"), file(null), null],
    ["a failed write was not repeated", app(4, 2, "write-failed"), file(null), "write-failed"],
    ["it is not known what the file had before", app(5, null), file(2), null],
    ["the user removed the rating that the file has", app(0, 5), file(5), null],
  ] as const)("keeps the rating of the app when %s", (_case, stored, read, review) => {
    expect(resolveStarRating(stored, read)).toEqual({
      starRating: stored.starRating,
      origin: "app",
      fileRating: read.starRating ?? 0,
      review,
    });
  });

  it("changes nothing when the file cannot be read", () => {
    const stored = app(4, 2, "file-changed");
    expect(resolveStarRating(stored, file(null, false))).toBe(stored);
  });

  it("notices a rating made in an older version that was opened in between", () => {
    const fromFile = (starRating: number | null, fileRating: number): StoredStarRating => ({
      starRating,
      origin: "file",
      fileRating,
      review: null,
    });
    expect(resolveStarRating(fromFile(5, 0), file(null))).toMatchObject({ starRating: 5, origin: "app", review: null });
    expect(resolveStarRating(fromFile(0, 5), file(5))).toMatchObject({ starRating: 0, origin: "app", review: null });
    expect(resolveStarRating(fromFile(null, 0), file(5))).toMatchObject({ starRating: 5, origin: "file" });
    expect(resolveStarRating(fromFile(3, 3), file(5))).toMatchObject({ starRating: 5, origin: "file" });
  });

  it("trusts a write into the file, also when a newer rating waits", () => {
    expect(resolveWrittenStarRating(app(5, 0, "write-failed"), 3)).toEqual(app(5, 3));
  });

  it("decides about ratings of older versions by comparing them with the file", () => {
    expect(resolveStarRating(old(4), file(4))).toMatchObject({ starRating: 4, origin: "file" });
    expect(resolveStarRating(old(4), file(null))).toMatchObject({ starRating: 4, origin: "app", review: null });
    expect(resolveStarRating(old(4), file(2))).toMatchObject({ starRating: 4, origin: "app", review: "file-changed" });
    expect(resolveStarRating(old(null), file(2))).toMatchObject({ starRating: 2, origin: "file" });
    expect(resolveStarRating(old(0), file(2))).toMatchObject({ starRating: 0, origin: "app", review: "file-changed" });
    expect(resolveStarRating(old(-1), file(2))).toMatchObject({ starRating: 2, origin: "file" });
  });
});
