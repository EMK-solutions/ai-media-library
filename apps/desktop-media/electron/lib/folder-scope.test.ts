import { describe, expect, it } from "vitest";
import { createFolderScope } from "./folder-scope";

type Case = [folder: string, target: string, expected: boolean];

function expectScope(folder: string, kept: string[], target: string, expected: boolean): void {
  expect(createFolderScope(folder, kept).contains(target)).toBe(expected);
}

const NFC_NAME = "Caf\u00e9";
const NFD_NAME = "Cafe\u0301";

describe("createFolderScope without kept folders", () => {
  it.each<Case>([
    ["D:\\Doc", "D:\\Doc", true],
    ["D:\\Doc", "D:\\Doc\\a.jpg", true],
    ["D:\\Doc", "D:\\Doc\\2020\\05\\trip\\a.jpg", true],
    ["D:\\Doc", "D:\\Docs\\a.jpg", false],
    ["D:\\Doc", "D:\\Doc.jpg", false],
    ["D:\\Doc", "D:\\Doc 2", false],
    ["D:\\Doc", "D:\\", false],
    ["D:\\Doc", "D:\\Other\\Doc\\a.jpg", false],
  ])("Windows folder %s, path %s: %s", (folder, target, expected) => {
    expectScope(folder, [], target, expected);
  });

  it.each<Case>([
    ["D:\\Photos", "d:\\PHOTOS\\A.JPG", true],
    ["D:\\Photos", "D:/Photos/a.jpg", true],
    ["D:/Photos/", "D:\\Photos\\a.jpg", true],
    ["D:\\Photos\\", "D:\\Photos", true],
    ["D:\\Photos", "D:\\Photos\\", true],
    ["D:\\Photos", "D:\\Photos\\..\\Docs\\a.jpg", false],
    ["D:\\Photos", "D:\\Docs\\..\\Photos\\a.jpg", true],
    ["D:\\Docs\\..\\Photos", "D:\\Docs\\a.jpg", false],
    ["D:\\", "D:\\a.jpg", true],
    ["D:\\", "D:\\", true],
    ["D:\\", "E:\\a.jpg", false],
  ])("Windows spelling: folder %s, path %s: %s", (folder, target, expected) => {
    expectScope(folder, [], target, expected);
  });

  it.each<Case>([
    ["\\\\server\\share\\photos", "\\\\server\\share\\photos\\a.jpg", true],
    ["\\\\server\\share\\photos", "\\\\SERVER\\Share\\photos\\a.jpg", true],
    ["\\\\server\\share\\photos", "\\\\server\\other\\photos\\a.jpg", false],
    ["\\\\server\\share\\photos", "\\\\server\\share\\photos2\\a.jpg", false],
    ["\\\\server\\share", "\\\\server\\share\\a.jpg", true],
    ["\\\\server\\share", "\\\\server\\share2\\a.jpg", false],
    ["//server/share", "\\\\server\\share\\a.jpg", true],
    ["\\\\server\\share", "//server/share/a.jpg", true],
  ])("server folder %s, path %s: %s", (folder, target, expected) => {
    expectScope(folder, [], target, expected);
  });

  it.each<Case>([
    ["/home/a", "/home/a", true],
    ["/home/a", "/home/a/x.jpg", true],
    ["/home/a/", "/home/a/b/c/x.jpg", true],
    ["/home/a", "/home/ab/x.jpg", false],
    ["/home/a", "/home/A/x.jpg", false],
    ["/home/a", "/home/a/../b/x.jpg", false],
    ["/home/a", "/home/a\\b/x.jpg", false],
    ["/home/a\\b", "/home/a\\b/x.jpg", true],
    ["/home/a\\b", "/home/a/b/x.jpg", false],
    ["/", "/", true],
    ["/", "/x.jpg", true],
    ["/", "/home/a/x.jpg", true],
    ["/", "D:\\a.jpg", false],
    ["/", "\\\\server\\share\\a.jpg", false],
    ["/", "//server/share/a.jpg", false],
  ])("POSIX folder %s, path %s: %s", (folder, target, expected) => {
    expectScope(folder, [], target, expected);
  });

  it.each<Case>([
    ["D:\\a_b", "D:\\a_b\\x.jpg", true],
    ["D:\\a_b", "D:\\axb\\x.jpg", false],
    ["D:\\100%", "D:\\100%\\x.jpg", true],
    ["D:\\100%", "D:\\100 days\\x.jpg", false],
    ["D:\\[ab]", "D:\\[ab]\\x.jpg", true],
    ["D:\\[ab]", "D:\\a\\x.jpg", false],
    ["D:\\Eva's", "D:\\Eva's\\x.jpg", true],
    ["D:\\Фото", "D:\\фото\\x.jpg", true],
    ["D:\\Фото", "D:\\Фото2\\x.jpg", false],
    [`/home/${NFC_NAME}`, `/home/${NFD_NAME}/x.jpg`, false],
  ])("special characters: folder %s, path %s: %s", (folder, target, expected) => {
    expectScope(folder, [], target, expected);
  });

  it.each<Case>([
    ["", "D:\\a.jpg", false],
    ["", "/a.jpg", false],
    ["", "", false],
    ["  ", "D:\\a.jpg", false],
    ["D:\\", "", false],
    ["/", "", false],
    ["/", "  ", false],
    ["\\", "\\\\server\\share\\a.jpg", false],
    ["//", "\\\\server\\share\\a.jpg", false],
    ["\\\\", "\\\\server\\share\\a.jpg", false],
    ["D:", "D:\\a.jpg", false],
  ])("no real folder or path: folder '%s', path '%s': %s", (folder, target, expected) => {
    expectScope(folder, [], target, expected);
  });
});

describe("createFolderScope with kept folders", () => {
  it.each<[folder: string, kept: string, target: string, expected: boolean]>([
    // Inside the removed folder
    ["D:\\Photos", "D:\\Photos\\A", "D:\\Photos\\A", false],
    ["D:\\Photos", "D:\\Photos\\A", "D:\\Photos\\A\\2020\\x.jpg", false],
    ["D:\\Photos", "D:\\Photos\\A", "D:\\Photos\\B\\x.jpg", true],
    ["D:\\Photos", "D:\\Photos\\A", "D:\\Photos", true],
    ["D:\\Photos", "d:/photos/a/", "D:\\Photos\\A\\x.jpg", false],
    ["/home/a", "/home/a/Keep", "/home/a/Keep/x.jpg", false],
    ["/home/a", "/home/a/Keep", "/home/a/keep/x.jpg", false],
    ["/home/a", "/home/a/Keep", "/home/a/other/x.jpg", true],
    // Similar names
    ["D:\\Photos", "D:\\Photos\\A", "D:\\Photos\\AB\\x.jpg", true],
    ["D:\\Photos", "D:\\Photos\\A", "D:\\Photos\\A.jpg", true],
    ["D:\\Doc", "D:\\Docs", "D:\\Doc\\x.jpg", true],
    // Above the removed folder, or the same folder
    ["D:\\Photos\\A", "D:\\Photos", "D:\\Photos\\A\\x.jpg", false],
    ["D:\\Photos", "d:\\photos", "D:\\Photos\\x.jpg", false],
    ["D:\\Photos", "D:/Photos/", "D:\\Photos", false],
    ["D:\\Photos", "D:\\", "D:\\Photos\\x.jpg", false],
    ["D:\\Photos", "D:", "D:\\Photos\\x.jpg", false],
    ["D:\\Photos", "E:\\", "D:\\Photos\\x.jpg", true],
    ["/home/a", "/", "/home/a/x.jpg", false],
    ["/home/a", "/HOME", "/home/a/x.jpg", false],
    ["\\\\server\\share\\a", "//server/share", "\\\\server\\share\\a\\x.jpg", false],
    // Unicode
    ["D:\\Photos", `D:\\Photos\\${NFC_NAME}`, `D:\\Photos\\${NFD_NAME}\\x.jpg`, false],
    ["/home/a", `/home/a/${NFD_NAME}`, `/home/a/${NFC_NAME}/x.jpg`, false],
    ["D:\\Photos", "D:\\Photos\\ΟΔΟΣ", "D:\\Photos\\οδοσ\\x.jpg", false],
    // Protects nothing
    ["D:\\Photos", "", "D:\\Photos\\x.jpg", true],
    ["D:\\Photos", " ", "D:\\Photos\\x.jpg", true],
    ["D:\\Photos", "/", "D:\\Photos\\x.jpg", true],
  ])("folder %s, kept '%s', path %s: %s", (folder, kept, target, expected) => {
    expectScope(folder, [kept], target, expected);
  });

  it("respects each of several kept folders", () => {
    const scope = createFolderScope("D:\\Photos", ["E:\\Other", "D:\\Photos\\A", "D:\\Photos\\B\\C"]);
    const targets = ["A\\x.jpg", "B\\x.jpg", "B\\C\\x.jpg", "C\\x.jpg"];
    expect(targets.filter((target) => scope.contains(`D:\\Photos\\${target}`))).toEqual(["B\\x.jpg", "C\\x.jpg"]);
  });
});

/** Small seeded generator (mulberry32), so that every run uses the same paths. */
function createRandom(seed: number): (limit: number) => number {
  let state = seed;
  return (limit) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  };
}

/** A path as a root and a list of names. The reference compares these and never sees the spelling. */
interface ModelPath {
  root: "D:" | "E:" | "\\\\server\\share" | "/";
  names: string[];
}

const ROOTS: ModelPath["root"][] = ["D:", "D:", "D:", "E:", "\\\\server\\share", "/", "/", "/"];
const NAMES = ["A", "a", "AB", "A B", "a_b", "axb", "A%", "[A]", "A.jpg", NFC_NAME, NFD_NAME];

function isPrefix(folder: ModelPath, target: ModelPath, fold: (name: string) => string): boolean {
  return (
    folder.root === target.root &&
    folder.names.every((name, index) => {
      const other = target.names[index];
      return other !== undefined && fold(name) === fold(other);
    })
  );
}

function isInScopeByReference(folder: ModelPath, kept: ModelPath[], target: ModelPath): boolean {
  const foldRemoved = (name: string): string => (folder.root === "/" ? name : name.toLowerCase());
  const foldKept = (name: string): string => name.normalize("NFD").toLowerCase();
  return isPrefix(folder, target, foldRemoved) && !kept.some((other) => isPrefix(other, target, foldKept));
}

function spell({ root, names }: ModelPath, random: (limit: number) => number): string {
  const isPosix = root === "/";
  const separator = (): string => (isPosix || random(4) === 0 ? "/" : "\\");
  const change = (text: string): string => (!isPosix && random(4) === 0 ? text.toUpperCase() : text);
  // A server path keeps both leading separators equal: `//` or `\\`.
  let spelled = isPosix ? "" : change(random(4) === 0 ? root.replaceAll("\\", "/") : root);
  for (const name of names) {
    const detour = random(8) === 0 ? `${separator()}zz${separator()}..` : random(8) === 0 ? `${separator()}.` : "";
    spelled += detour + separator() + change(name);
  }
  return names.length === 0 || random(5) === 0 ? spelled + separator() : spelled;
}

describe("createFolderScope with real paths", () => {
  type RealCase = [name: string, folder: string, real: string, kept: string[], target: string, expected: boolean];
  /** `kept` holds the real paths of the kept folders too, as the caller gives them. */
  it.each<RealCase>([
    ["a link to a kept folder", "D:\\Link", "D:\\Photos", ["D:\\Photos"], "D:\\Link\\a.jpg", false],
    ["a link to a folder in a kept one", "D:\\Link", "D:\\Photos\\2020", ["D:\\Photos"], "D:\\Link\\a.jpg", false],
    ["a link to a parent, file in the kept one", "D:\\Link", "D:\\Photos", ["D:\\Photos\\Keep"], "D:\\Link\\KEEP\\a.jpg", false],
    ["a link to a parent, file beside the kept one", "D:\\Link", "D:\\Photos", ["D:\\Photos\\Keep"], "D:\\Link\\Keep 2\\a.jpg", true],
    ["a link to another folder", "D:\\Link", "D:\\Photos", ["D:\\Photos 2"], "D:\\Link\\a.jpg", true],
    ["a kept link into the folder", "D:\\Photos", "D:\\Photos", ["E:\\Link", "D:\\Photos\\Keep"], "D:\\Photos\\Keep\\a.jpg", false],
    ["a kept link into the folder, other file", "D:\\Photos", "D:\\Photos", ["E:\\Link", "D:\\Photos\\Keep"], "D:\\Photos\\a.jpg", true],
    ["two links to one folder", "D:\\Link", "E:\\Real", ["D:\\Other link", "E:\\Real"], "D:\\Link\\a.jpg", false],
    ["a whole subst drive", "P:\\", "D:\\Photos", ["D:\\Photos\\Keep"], "P:\\Keep\\a.jpg", false],
    ["a whole subst drive, other file", "P:\\", "D:\\Photos", ["D:\\Photos\\Keep"], "P:\\a.jpg", true],
    ["a mapped drive", "P:\\", "\\\\nas\\share\\", ["\\\\NAS\\share\\Keep"], "P:\\Keep\\a.jpg", false],
    ["a link to a drive root", "D:\\Link", "E:\\", ["E:\\Keep"], "D:\\Link\\Keep\\a.jpg", false],
    ["a kept drive root", "D:\\Link", "E:\\Photos", ["E:\\"], "D:\\Link\\a.jpg", false],
    ["a kept subst drive", "D:\\Photos", "D:\\Photos", ["P:\\", "D:\\Photos"], "D:\\Photos\\a.jpg", false],
    ["the folder itself", "D:\\Link", "D:\\Photos", ["D:\\Photos"], "D:\\Link", false],
    ["a path outside the folder", "D:\\Link", "D:\\Photos", [], "D:\\Photos\\a.jpg", false],
    ["a POSIX link", "/link", "/home/photos", ["/home/photos/keep"], "/link/Keep/a.jpg", false],
    ["a POSIX link, other file", "/link", "/home/photos", ["/home/photos/keep"], "/link/a.jpg", true],
    ["a POSIX link to the root", "/link", "/", ["/keep"], "/link/keep/a.jpg", false],
    ["the POSIX root", "/", "/", ["/link", "/keep"], "/keep/a.jpg", false],
  ])("%s", (_name, folder, real, kept, target, expected) => {
    expect(createFolderScope(folder, kept, real).contains(target)).toBe(expected);
  });

  it("compares only the text when the real path is not known", () => {
    expect(createFolderScope("D:\\Link", ["D:\\Photos"], null).contains("D:\\Link\\a.jpg")).toBe(true);
  });
});

describe("createFolderScope compared with a simple reference", () => {
  it("gives the same answer for 40,000 random cases", () => {
    const random = createRandom(20261226);
    const pickNames = (maxCount: number): string[] =>
      Array.from({ length: random(maxCount + 1) }, () => NAMES[random(NAMES.length)] ?? "A");
    const pickRoot = (): ModelPath["root"] => ROOTS[random(ROOTS.length)] ?? "D:";
    /** Mostly near the given path, because unrelated paths test little. */
    const pickNear = (base: ModelPath, maxExtra: number): ModelPath => {
      const names = random(6) === 0 ? base.names.slice(0, -1) : base.names;
      return random(6) === 0
        ? { root: pickRoot(), names: pickNames(3) }
        : { root: base.root, names: [...names, ...pickNames(maxExtra)] };
    };

    const counts = { inScope: 0, protectedByKept: 0, outside: 0 };
    const differences: string[] = [];
    for (let run = 0; run < 40_000; run += 1) {
      const folder: ModelPath = { root: pickRoot(), names: pickNames(2) };
      const target = pickNear(folder, 3);
      const kept = Array.from({ length: random(3) }, () => pickNear(random(2) === 0 ? folder : target, 1));

      const expected = isInScopeByReference(folder, kept, target);
      const isInside = isInScopeByReference(folder, [], target);
      counts[expected ? "inScope" : isInside ? "protectedByKept" : "outside"] += 1;

      const [folderText, targetText] = [spell(folder, random), spell(target, random)];
      const keptTexts = kept.map((other) => spell(other, random));
      if (createFolderScope(folderText, keptTexts).contains(targetText) !== expected) {
        differences.push(JSON.stringify({ folderText, keptTexts, targetText, expected }));
      }
    }

    expect(differences.slice(0, 5)).toEqual([]);
    // Each kind of answer must be common, otherwise the comparison proves little.
    expect(Math.min(...Object.values(counts))).toBeGreaterThan(4_000);
  });
});
