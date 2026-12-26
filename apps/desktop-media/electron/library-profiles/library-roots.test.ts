import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetActiveLibraryForTesting,
  resolveActiveLibrary,
  setActiveLibraryOpenState,
  type LibraryOpenState,
} from "./active-library";
import {
  getLibraryRootsWriteTarget,
  readActiveLibraryRoots,
  writeLibraryRootsFile,
} from "./library-roots";
import { createInitialRegistry, serializeLibraryRegistry } from "./registry-format";

const NOW = "2026-12-25T10:00:00.000Z";
const SHARED_ROOTS = ["/photos/shared"];
const OWN_ROOTS = ["/photos/own"];

let userDataPath: string;
let ownFile: string;

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-library-roots-test-"));
  ownFile = path.join(userDataPath, "libraries", "second", "library-settings.json");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  __resetActiveLibraryForTesting();
  vi.restoreAllMocks();
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

function activateSecondLibrary(): void {
  const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
  const second = {
    id: "second",
    name: "Documents",
    dataDir: "libraries/second",
    createdAt: NOW,
    initializedAt: null,
    removedAt: null,
  };
  const text = serializeLibraryRegistry({
    ...initial,
    activeLibraryId: "second",
    libraries: [...initial.libraries, second],
  });
  fs.writeFileSync(path.join(userDataPath, "libraries.json"), text);
  resolveActiveLibrary(userDataPath);
}

function writeOwnFile(text: string): void {
  fs.mkdirSync(path.dirname(ownFile), { recursive: true });
  fs.writeFileSync(ownFile, text);
}

describe("which roots are read and written", () => {
  it("uses the shared file before a library is resolved", async () => {
    expect(getLibraryRootsWriteTarget()).toEqual({ kind: "shared" });
    expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual(SHARED_ROOTS);
  });

  it.each<[LibraryOpenState, "shared" | "keep"]>([
    ["pending", "shared"],
    ["open", "shared"],
    ["failed", "keep"],
  ])("default library, %s: reads the shared file, write target is %s", async (state, kind) => {
    resolveActiveLibrary(userDataPath);
    setActiveLibraryOpenState(state);

    expect(getLibraryRootsWriteTarget()).toEqual({ kind });
    expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual(SHARED_ROOTS);
  });

  it.each<[LibraryOpenState, "library-file" | "keep"]>([
    ["pending", "keep"],
    ["open", "library-file"],
    ["failed", "keep"],
  ])("other library, %s: reads its own file, write target is %s", async (state, kind) => {
    activateSecondLibrary();
    writeOwnFile(JSON.stringify({ version: 1, libraryRoots: OWN_ROOTS }));
    setActiveLibraryOpenState(state);

    const expected = kind === "library-file" ? { kind, filePath: ownFile } : { kind };
    expect(getLibraryRootsWriteTarget()).toEqual(expected);
    expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual(OWN_ROOTS);
  });

  it.each<LibraryOpenState>(["pending", "failed"])(
    "list that cannot be resolved, %s: reads no roots and writes none",
    async (state) => {
      fs.writeFileSync(path.join(userDataPath, "libraries.json"), "{ damaged");
      resolveActiveLibrary(userDataPath);
      setActiveLibraryOpenState(state);

      expect(getLibraryRootsWriteTarget()).toEqual({ kind: "keep" });
      expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual([]);
    },
  );
});

describe("reading the file of another library", () => {
  beforeEach(activateSecondLibrary);

  it("returns no roots for a missing file, without a warning", async () => {
    expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual([]);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each(["{ damaged", "null", "[]", '{ "version": 1 }', '{ "libraryRoots": "/photos" }'])(
    "returns no roots and warns for the damaged file %s",
    async (text) => {
      writeOwnFile(text);

      expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual([]);
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(ownFile));
    },
  );

  it("returns no roots and warns when the file cannot be read", async () => {
    fs.mkdirSync(ownFile, { recursive: true });

    expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual([]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(ownFile));
  });

  it("never writes a file of a newer version", async () => {
    const text = JSON.stringify({ version: 2, libraryRoots: OWN_ROOTS });
    writeOwnFile(text);
    setActiveLibraryOpenState("open");

    expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual([]);
    expect(getLibraryRootsWriteTarget()).toEqual({ kind: "keep" });
    await writeLibraryRootsFile(userDataPath, ownFile, []);
    expect(fs.readFileSync(ownFile, "utf-8")).toBe(text);
  });

  it("drops entries that are not strings", async () => {
    writeOwnFile(JSON.stringify({ version: 1, libraryRoots: ["/a", 1, null, {}, "/b"] }));

    expect(await readActiveLibraryRoots(SHARED_ROOTS)).toEqual(["/a", "/b"]);
  });
});

describe("writeLibraryRootsFile", () => {
  it("creates the file and replaces changed roots", async () => {
    await writeLibraryRootsFile(userDataPath, ownFile, ["/a"]);
    await writeLibraryRootsFile(userDataPath, ownFile, ["/b", "/a"]);

    const stored: unknown = JSON.parse(fs.readFileSync(ownFile, "utf-8"));
    expect(stored).toEqual({ version: 1, libraryRoots: ["/b", "/a"] });
    expect(fs.readdirSync(path.dirname(ownFile))).toEqual(["library-settings.json"]);
  });

  it("does not rewrite the file when the roots are equal", async () => {
    // Other formatting than the app writes, so a rewrite would change the text.
    const text = '{"version":1,"libraryRoots":["/a","/b"]}';
    writeOwnFile(text);

    await writeLibraryRootsFile(userDataPath, ownFile, ["/a", "/b"]);
    expect(fs.readFileSync(ownFile, "utf-8")).toBe(text);

    await writeLibraryRootsFile(userDataPath, ownFile, ["/b", "/a"]);
    expect(fs.readFileSync(ownFile, "utf-8")).not.toBe(text);
  });

  it("keeps a copy of a damaged file before it writes", async () => {
    writeOwnFile("{ damaged");

    await writeLibraryRootsFile(userDataPath, ownFile, []);

    const stored: unknown = JSON.parse(fs.readFileSync(ownFile, "utf-8"));
    expect(stored).toEqual({ version: 1, libraryRoots: [] });
    const [kept, ...others] = fs
      .readdirSync(path.dirname(ownFile))
      .filter((name) => name !== "library-settings.json");
    expect(others).toEqual([]);
    expect(kept).toMatch(/^library-settings\.json\.damaged-[\dTZ-]+$/);
    expect(fs.readFileSync(path.join(path.dirname(ownFile), String(kept)), "utf-8")).toBe("{ damaged");
  });
});
