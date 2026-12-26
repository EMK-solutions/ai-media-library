import { describe, expect, it } from "vitest";
import { findSharedParts, listWithParents, type IdentifiedFolder } from "./folder-identity";

describe("listWithParents", () => {
  it.each<[string, string[]]>([
    ["D:\\Photos\\2020", ["D:\\Photos\\2020", "D:\\Photos", "D:\\"]],
    ["D:/Photos/", ["D:\\Photos", "D:\\"]],
    ["D:\\", ["D:\\"]],
    ["D:", ["D:\\"]],
    // A share has nothing above it.
    ["\\\\nas\\share\\a", ["\\\\nas\\share\\a", "\\\\nas\\share\\"]],
    ["\\\\nas\\share", ["\\\\nas\\share\\"]],
    ["//nas/share/a", ["\\\\nas\\share\\a", "\\\\nas\\share\\"]],
    ["/home/a/", ["/home/a", "/home", "/"]],
    ["/", ["/"]],
    ["", []],
    ["  ", []],
  ])("%s", (folder, expected) => {
    expect(listWithParents(folder)).toEqual(expected);
  });
});

describe("findSharedParts", () => {
  /** Each folder with the given identities, the folder itself first. */
  const chain = (folder: string, ids: Array<string | null>): IdentifiedFolder[] =>
    listWithParents(folder).map((path, index) => ({ path, id: ids[index] ?? null }));

  const removed = chain("D:\\Photos\\2020", ["2020", "photos", "drive"]);
  const find = (kept: IdentifiedFolder[]): string[] => findSharedParts("d:\\photos\\2020", removed, kept);

  it("gives the whole folder for the same folder and for each one above it", () => {
    for (const id of ["2020", "photos", "drive"]) {
      expect(find(chain("Z:\\x", [id, "other"]))).toEqual(["d:\\photos\\2020"]);
    }
  });

  it("gives the rest of the path for a kept folder inside it", () => {
    expect(find(chain("Z:\\y\\May\\1", ["1", "may", "2020", "z"]))).toEqual(["d:\\photos\\2020\\\\May\\1"]);
    // The removed folder is a whole share or drive.
    expect(find(chain("Z:\\May", ["may", "2020"]))).toEqual(["d:\\photos\\2020\\May"]);
    const posix = chain("/home/a", ["a", "home"]);
    expect(findSharedParts("/home/a", posix, chain("/mnt/b/c", ["c", "a"]))).toEqual(["/home/a//c"]);
  });

  it("gives nothing when only the folders above are the same", () => {
    expect(find(chain("D:\\Photos\\2021", ["2021", "photos", "drive"]))).toEqual([]);
  });

  it("never matches an unknown identity", () => {
    const unknown = chain("D:\\a", [null, null]);
    expect(findSharedParts("D:\\a", unknown, chain("Z:\\b", [null, null]))).toEqual([]);
    expect(findSharedParts("D:\\a", [], [])).toEqual([]);
  });

  it("still uses the folders above when the identity of the folder itself is not known", () => {
    expect(findSharedParts("D:\\a\\b", chain("D:\\a\\b", [null, "a"]), chain("Z:\\", ["a"]))).toEqual(["D:\\a\\b"]);
  });
});
