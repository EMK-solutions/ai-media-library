import { describe, expect, it } from "vitest";
import type { LibraryProfile } from "../../src/shared/library-profiles";
import {
  createInitialRegistry,
  parseLibraryRegistry,
  serializeLibraryRegistry,
  type LibraryRegistry,
} from "./registry-format";

const NOW = "2026-12-25T10:00:00.000Z";

const defaultLibrary: LibraryProfile = {
  id: "default",
  name: "My library",
  dataDir: ".",
  createdAt: NOW,
  initializedAt: NOW,
  removedAt: null,
};
const family: LibraryProfile = {
  id: "family-1",
  name: "Family",
  dataDir: "libraries/family-1",
  createdAt: NOW,
  initializedAt: null,
  removedAt: null,
};

function registry(libraries: LibraryProfile[], activeLibraryId = "default"): LibraryRegistry {
  return { version: 1, activeLibraryId, libraries };
}

/** The raw file, with fields of the second library replaced. */
function rawWithFamily(changes: Record<string, unknown>): string {
  return JSON.stringify({ ...registry([]), libraries: [defaultLibrary, { ...family, ...changes }] });
}

function rawWithDefault(changes: Record<string, unknown>): string {
  return JSON.stringify({ ...registry([]), libraries: [{ ...defaultLibrary, ...changes }] });
}

describe("parseLibraryRegistry", () => {
  it("reads back what was serialized", () => {
    const removed = { ...family, id: "old", dataDir: "D:\\Old", removedAt: NOW };
    const original = registry([defaultLibrary, family, removed], "family-1");
    expect(parseLibraryRegistry(serializeLibraryRegistry(original))).toEqual({
      status: "ok",
      registry: original,
    });
  });

  it.each<[string, string]>([
    ["an empty file", ""],
    ["cut off JSON", '{ "version": 1, "libraries": ['],
    ["null", "null"],
    ["an array", "[]"],
    ["no version", JSON.stringify({ activeLibraryId: "default", libraries: [defaultLibrary] })],
    ["version 0", JSON.stringify({ ...registry([defaultLibrary]), version: 0 })],
    ["version 1.5", JSON.stringify({ ...registry([defaultLibrary]), version: 1.5 })],
    ["a text version", JSON.stringify({ ...registry([defaultLibrary]), version: "2" })],
    ["libraries that are not a list", JSON.stringify({ ...registry([]), libraries: {} })],
    ["an entry that is not an object", JSON.stringify({ ...registry([]), libraries: [defaultLibrary, null] })],
    ["a duplicate ID", JSON.stringify(registry([defaultLibrary, family, { ...family, dataDir: "other" }]))],
    ["an ID with forbidden characters", rawWithFamily({ id: "Family_1" })],
    ["an ID that is too long", rawWithFamily({ id: "a".repeat(65) })],
    ["an ID that is not text", rawWithFamily({ id: 5 })],
    ["a blank name", rawWithFamily({ name: "  " })],
    ["a missing name", rawWithFamily({ name: undefined })],
    ["an invalid createdAt", rawWithFamily({ createdAt: "yesterday" })],
    ["createdAt null", rawWithFamily({ createdAt: null })],
    ["an invalid initializedAt", rawWithFamily({ initializedAt: "soon" })],
    ["a missing initializedAt", rawWithFamily({ initializedAt: undefined })],
    ["an invalid removedAt", rawWithFamily({ removedAt: 5 })],
    ["an invalid data folder", rawWithFamily({ dataDir: "../other" })],
    ["a duplicate data folder", JSON.stringify(registry([defaultLibrary, family, { ...family, id: "b" }]))],
    ["no default library", JSON.stringify(registry([family], "family-1"))],
    ["a default library in another folder", rawWithDefault({ dataDir: "libraries/default" })],
    ["a removed default library", rawWithDefault({ removedAt: NOW })],
    ["another library in the default folder", JSON.stringify(registry([{ ...family, dataDir: "." }], "family-1"))],
    ["an unknown active library", JSON.stringify(registry([defaultLibrary], "family-1"))],
    [
      "a removed active library",
      JSON.stringify(registry([defaultLibrary, { ...family, removedAt: NOW }], "family-1")),
    ],
  ])("is damaged for %s", (_name, raw) => {
    expect(parseLibraryRegistry(raw)).toEqual({ status: "damaged" });
  });

  it("reports a newer version, whatever else the file holds", () => {
    expect(parseLibraryRegistry('{ "version": 2, "shelves": [] }')).toEqual({ status: "newer-version" });
  });

  it("accepts duplicate names and more than 10 libraries", () => {
    const others = Array.from({ length: 10 }, (_, index) => ({
      ...family,
      id: `lib-${index}`,
      dataDir: `libraries/lib-${index}`,
    }));
    const parsed = parseLibraryRegistry(JSON.stringify(registry([defaultLibrary, ...others])));
    expect(parsed.status === "ok" && parsed.registry.libraries).toHaveLength(11);
  });
});

describe("serializeLibraryRegistry", () => {
  it("throws for an invalid list", () => {
    expect(() => serializeLibraryRegistry(registry([defaultLibrary], "unknown"))).toThrow();
  });
});

describe("createInitialRegistry", () => {
  it.each([
    [true, NOW],
    [false, null],
  ])("holds the default library (database exists: %s)", (defaultDatabaseExists, initializedAt) => {
    const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists });
    expect(initial).toEqual(registry([{ ...defaultLibrary, initializedAt }]));
    expect(() => serializeLibraryRegistry(initial)).not.toThrow();
  });
});
