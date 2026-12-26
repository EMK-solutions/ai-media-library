import { describe, expect, it } from "vitest";
import { folderDisplayName, libraryRootLabels } from "./library-root-labels";

const labels = (...roots: string[]): string[] => {
  const result = libraryRootLabels(roots);
  return roots.map((root) => result.get(root) ?? "missing");
};

describe("folderDisplayName", () => {
  it.each([
    ["C:\\Media\\Photos", "Photos"],
    ["C:/Media/Photos/", "Photos"],
    ["/home/media/photos", "photos"],
    ["/home/media/photos/", "photos"],
    ["\\\\server\\share\\Photos", "Photos"],
    ["D:\\", "D:"],
    ["/", "/"],
    ["\\\\server\\share", "\\\\server\\share"],
  ])("names %s", (path, name) => {
    expect(folderDisplayName(path)).toBe(name);
  });
});

describe("libraryRootLabels", () => {
  it.each([
    ["C:\\Media\\Photos", "Photos"],
    ["C:/Media/Photos", "Photos"],
    ["/home/media/photos", "photos"],
    ["C:\\Media\\Photos\\", "Photos"],
    ["/home/media/photos/", "photos"],
    ["\\\\server\\share\\Photos", "Photos"],
  ])("shows the last folder of %s", (root, label) => {
    expect(labels(root)).toEqual([label]);
  });

  it.each([
    ["D:\\", "D:"],
    ["/", "/"],
    ["\\\\server\\share", "\\\\server\\share"],
    ["\\\\server\\share\\", "\\\\server\\share"],
  ])("shows the path of the root %s", (root, label) => {
    expect(labels(root)).toEqual([label]);
  });

  it("adds the parent to two equal names", () => {
    expect(labels("C:\\Archive\\Photos", "C:\\Phone\\Photos")).toEqual(["Photos (Archive)", "Photos (Phone)"]);
    expect(labels("D:\\Photos", "E:\\Photos")).toEqual(["Photos (D:)", "Photos (E:)"]);
  });

  it("compares names without case", () => {
    expect(labels("C:\\Archive\\Photos", "/phone/photos")).toEqual(["Photos (Archive)", "photos (phone)"]);
  });

  it("leaves a third name alone", () => {
    expect(labels("C:\\Archive\\Photos", "C:\\Scans", "C:\\Phone\\Photos")).toEqual([
      "Photos (Archive)",
      "Scans",
      "Photos (Phone)",
    ]);
  });

  it("shows the full path when the parents are equal too", () => {
    expect(labels("D:\\Media\\Photos", "E:\\media\\Photos\\", "E:\\Phone\\Photos")).toEqual([
      "D:\\Media\\Photos",
      "E:\\media\\Photos",
      "Photos (Phone)",
    ]);
  });

  it("gives nothing without roots", () => {
    expect(libraryRootLabels([]).size).toBe(0);
  });
});
