import { describe, expect, it } from "vitest";
import {
  canAddLibrary,
  MAX_LIBRARY_NAME_LENGTH,
  validateLibraryName,
  type LibraryProfile,
} from "./library-profiles";

const NOW = "2026-12-25T10:00:00.000Z";

function library(id: string, name: string, removedAt: string | null = null): LibraryProfile {
  return { id, name, dataDir: `libraries/${id}`, createdAt: NOW, initializedAt: null, removedAt };
}

function manyLibraries(count: number): LibraryProfile[] {
  return Array.from({ length: count }, (_, index) => library(`lib-${index}`, `Library ${index}`));
}

describe("validateLibraryName", () => {
  it("trims the name and collapses whitespace", () => {
    expect(validateLibraryName("  Family \t\n photos ", [])).toEqual({ ok: true, name: "Family photos" });
  });

  it("stores the composed Unicode form", () => {
    expect(validateLibraryName("Cafe\u0301", [])).toEqual({ ok: true, name: "Caf\u00e9" });
  });

  it.each(["", "   ", "\n\t"])("rejects an empty or blank name (%j)", (name) => {
    expect(validateLibraryName(name, [])).toEqual({ ok: false, problem: "empty" });
  });

  it("accepts 60 characters and rejects 61, counted after normalizing", () => {
    const longest = "a".repeat(MAX_LIBRARY_NAME_LENGTH);
    expect(longest).toHaveLength(60);
    expect(validateLibraryName(`  ${longest}  `, [])).toEqual({ ok: true, name: longest });
    expect(validateLibraryName(`${longest}a`, [])).toEqual({ ok: false, problem: "too-long" });
  });

  it("rejects a duplicate with other letter case", () => {
    expect(validateLibraryName("FAMILY", [library("a", "Family")])).toEqual({
      ok: false,
      problem: "duplicate",
    });
  });

  it("allows a library to keep its own name, but not to take another one", () => {
    const libraries = [library("a", "Family"), library("b", "Documents")];
    expect(validateLibraryName("family", libraries, "a")).toEqual({ ok: true, name: "family" });
    expect(validateLibraryName("Documents", libraries, "a")).toEqual({ ok: false, problem: "duplicate" });
  });

  it("allows the name of a removed library", () => {
    expect(validateLibraryName("Family", [library("a", "Family", NOW)])).toEqual({ ok: true, name: "Family" });
  });
});

describe("canAddLibrary", () => {
  it("allows up to 10 libraries that are not removed", () => {
    expect(canAddLibrary(manyLibraries(9))).toBe(true);
    expect(canAddLibrary(manyLibraries(10))).toBe(false);
    expect(canAddLibrary([...manyLibraries(9), library("removed", "Old", NOW)])).toBe(true);
  });
});
