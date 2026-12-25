import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DATABASE_FILE_NAME,
  getLibraryFolderKey,
  hasDatabaseFile,
  isUsableLibraryFolder,
  isValidLibraryDataDir,
  resolveLibraryDataDir,
} from "./library-files";

describe("resolveLibraryDataDir", () => {
  it.each(["C:\\Users\\me\\data\\", "/home/me/data/", "relative/../data"])(
    "returns userData unchanged for the default library (%s)",
    (userDataPath) => {
      expect(resolveLibraryDataDir(userDataPath, ".")).toBe(userDataPath);
    },
  );

  it.each([
    ["C:\\Users\\me\\data", "C:\\Users\\me\\data\\libraries\\abc"],
    ["C:/Users/me/data", "C:\\Users\\me\\data\\libraries\\abc"],
    ["\\\\server\\share\\data", "\\\\server\\share\\data\\libraries\\abc"],
    ["/home/me/data", "/home/me/data/libraries/abc"],
  ])("joins a relative folder in the style of %s", (userDataPath, expected) => {
    expect(resolveLibraryDataDir(userDataPath, "libraries/abc")).toBe(expected);
  });

  it.each(["D:\\Libraries\\abc", "D:/Libraries/abc", "\\\\server\\share\\abc", "/mnt/libraries/abc"])(
    "returns the absolute folder %s unchanged",
    (dataDir) => {
      expect(resolveLibraryDataDir("C:\\Users\\me\\data", dataDir)).toBe(dataDir);
      expect(resolveLibraryDataDir("/home/me/data", dataDir)).toBe(dataDir);
    },
  );
});

describe("isValidLibraryDataDir", () => {
  it.each([".", "libraries/abc", "abc", "D:\\Libraries", "D:/Libraries", "\\\\server\\share", "/mnt/abc"])(
    "accepts %j",
    (dataDir) => {
      expect(isValidLibraryDataDir(dataDir)).toBe(true);
    },
  );

  it.each([
    "",
    "libraries/a\0b",
    "/mnt/a\0b",
    "libraries\\abc",
    "\\libraries",
    "C:folder",
    "C:",
    "libraries/a:b",
    "libraries//abc",
    "libraries/",
    "./abc",
    "libraries/./abc",
    "..",
    "../abc",
    "libraries/../abc",
  ])("rejects %j", (dataDir) => {
    expect(isValidLibraryDataDir(dataDir)).toBe(false);
  });
});

describe("isUsableLibraryFolder", () => {
  it.each<[string, boolean, boolean]>([
    ["D:\\Libraries\\abc", true, false],
    ["D:/Libraries/abc", true, false],
    ["\\\\server\\share\\abc", true, false],
    ["//server/share/abc", true, true],
    ["/mnt/abc", false, true],
    ["libraries/abc", false, false],
  ])("%s: %s on Windows, %s on Linux and macOS", (folder, onWindows, onPosix) => {
    expect(isUsableLibraryFolder(folder, "win32")).toBe(onWindows);
    expect(isUsableLibraryFolder(folder, "linux")).toBe(onPosix);
    expect(isUsableLibraryFolder(folder, "darwin")).toBe(onPosix);
  });
});

describe("getLibraryFolderKey", () => {
  it.each<[string, string, boolean]>([
    ["C:\\Data\\Abc", "c:/data/x/../abc/", true],
    ["\\\\NAS\\share\\abc", "\\\\nas\\share\\abc\\", true],
    ["/mnt/abc", "/mnt/x/../abc/", true],
    ["/mnt/abc", "/mnt/Abc", false],
    ["C:\\Data\\abc", "D:\\Data\\abc", false],
  ])("%s and %s are the same folder: %s", (first, second, isSame) => {
    expect(getLibraryFolderKey(first) === getLibraryFolderKey(second)).toBe(isSame);
  });
});

describe("hasDatabaseFile", () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-library-files-test-"));
  });

  afterEach(() => {
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("is false when the folder or the file is missing", () => {
    expect(hasDatabaseFile(path.join(dataDir, "missing"))).toBe(false);
    expect(hasDatabaseFile(dataDir)).toBe(false);
  });

  it("is false for an empty file", () => {
    fs.writeFileSync(path.join(dataDir, DATABASE_FILE_NAME), "");
    expect(hasDatabaseFile(dataDir)).toBe(false);
  });

  it("is false for a folder with that name", () => {
    fs.mkdirSync(path.join(dataDir, DATABASE_FILE_NAME));
    expect(hasDatabaseFile(dataDir)).toBe(false);
  });

  it("is true for a file with content", () => {
    fs.writeFileSync(path.join(dataDir, DATABASE_FILE_NAME), "x");
    expect(hasDatabaseFile(dataDir)).toBe(true);
  });
});
