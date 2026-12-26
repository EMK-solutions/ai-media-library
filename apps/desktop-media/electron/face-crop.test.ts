import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const electronPaths = vi.hoisted(() => ({ userData: "" }));

vi.mock("electron", () => ({
  app: {
    getPath(name: string): string {
      if (name === "userData") return electronPaths.userData;
      throw new Error(`Unexpected getPath(${name}) in test`);
    },
  },
}));

import {
  deleteFaceCropById,
  deleteFaceCropFiles,
  getCropFilePath,
  getFaceCropsDir,
  saveFaceCropToFile,
} from "./face-crop";
import {
  __resetActiveLibraryForTesting,
  resolveActiveLibrary,
} from "./library-profiles/active-library";
import { createInitialRegistry, serializeLibraryRegistry } from "./library-profiles/registry-format";

const NOW = "2026-12-25T10:00:00.000Z";
const FACE_ID = "face-1";

let userDataPath: string;

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-face-crop-test-"));
  electronPaths.userData = userDataPath;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  __resetActiveLibraryForTesting();
  vi.restoreAllMocks();
  electronPaths.userData = "";
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

function activateSecondLibrary(): string {
  const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
  const second = {
    id: "second",
    name: "Documents",
    dataDir: "libraries/second",
    createdAt: NOW,
    initializedAt: null,
    removedAt: null,
  };
  fs.writeFileSync(
    path.join(userDataPath, "libraries.json"),
    serializeLibraryRegistry({
      ...initial,
      activeLibraryId: "second",
      libraries: [...initial.libraries, second],
    }),
  );
  resolveActiveLibrary(userDataPath);
  return path.join(userDataPath, "libraries", "second", "face-crops");
}

describe("face crop files", () => {
  it("are in the app data folder when no library is active", () => {
    expect(getFaceCropsDir()).toBe(path.join(userDataPath, "face-crops"));
  });

  it("are in the second library's own folder", () => {
    const cropsDir = activateSecondLibrary();

    expect(getFaceCropsDir()).toBe(cropsDir);
    expect(getCropFilePath(FACE_ID)).toBe(path.join(cropsDir, `${FACE_ID}.jpg`));
  });

  it("of the default library stay untouched when the second library saves and deletes the same ID", async () => {
    const defaultCrop = path.join(userDataPath, "face-crops", `${FACE_ID}.jpg`);
    fs.mkdirSync(path.dirname(defaultCrop));
    fs.writeFileSync(defaultCrop, "default crop");
    const cropsDir = activateSecondLibrary();

    const saved = await saveFaceCropToFile(FACE_ID, Buffer.from("second crop").toString("base64"));

    expect(saved).toBe(path.join(cropsDir, `${FACE_ID}.jpg`));
    expect(fs.readFileSync(saved, "utf-8")).toBe("second crop");
    expect(fs.readFileSync(defaultCrop, "utf-8")).toBe("default crop");

    await deleteFaceCropById(FACE_ID);

    expect(fs.existsSync(saved)).toBe(false);
    expect(fs.readFileSync(defaultCrop, "utf-8")).toBe("default crop");
  });

  it("have no folder when the active library could not be resolved", async () => {
    fs.writeFileSync(path.join(userDataPath, "libraries.json"), "{ damaged");
    resolveActiveLibrary(userDataPath);

    expect(() => getFaceCropsDir()).toThrow("The list of libraries is damaged");
    await expect(saveFaceCropToFile(FACE_ID, "")).rejects.toThrow("The list of libraries is damaged");
    expect(fs.existsSync(path.join(userDataPath, "face-crops"))).toBe(false);
  });
});

describe("deleteFaceCropFiles", () => {
  function writeCrops(names: string[]): string {
    const dir = activateSecondLibrary();
    fs.mkdirSync(dir, { recursive: true });
    for (const name of names) fs.writeFileSync(path.join(dir, name), "crop");
    return dir;
  }

  it("deletes only the pictures of the given faces", async () => {
    const dir = writeCrops(["face-1.jpg", "face-2.jpg", "face-1.png", "face-1.jpg.tmp", "face-10.jpg"]);
    const defaultCrop = path.join(userDataPath, "face-crops", "face-1.jpg");
    fs.mkdirSync(path.dirname(defaultCrop));
    fs.writeFileSync(defaultCrop, "default crop");

    await deleteFaceCropFiles(new Set(["face-1", "face-without-picture"]));

    expect(fs.readdirSync(dir).sort()).toEqual(["face-1.jpg.tmp", "face-1.png", "face-10.jpg", "face-2.jpg"]);
    expect(fs.existsSync(defaultCrop)).toBe(true);
  });

  it("ignores a missing folder", async () => {
    await expect(deleteFaceCropFiles(new Set([FACE_ID]))).resolves.toBeUndefined();
    expect(fs.existsSync(getFaceCropsDir())).toBe(false);
  });

  it("never follows an ID that looks like a path", async () => {
    const dir = writeCrops(["face-1.jpg"]);
    const outside = path.join(userDataPath, "x.jpg");
    const beside = path.join(path.dirname(dir), "x.jpg");
    fs.writeFileSync(outside, "photo");
    fs.writeFileSync(beside, "photo");

    const ids = ["../x", "..\\x", "../../../x", "..\\..\\..\\x", outside.slice(0, -4), "", ".", "*"];
    await deleteFaceCropFiles(new Set(ids));

    expect(fs.existsSync(outside)).toBe(true);
    expect(fs.existsSync(beside)).toBe(true);
    expect(fs.readdirSync(dir)).toEqual(["face-1.jpg"]);
  });

  it("deletes the others when one cannot be deleted, and then throws", async () => {
    const dir = writeCrops(["face-2.jpg"]);
    // unlink fails for a folder on every system.
    fs.mkdirSync(path.join(dir, "face-1.jpg"));

    await expect(deleteFaceCropFiles(new Set(["face-1", "face-2"]))).rejects.toThrow("1 files in");
    expect(fs.readdirSync(dir)).toEqual(["face-1.jpg"]);
  });
});
