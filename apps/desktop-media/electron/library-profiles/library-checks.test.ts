import { describe, expect, it } from "vitest";
import type { LibraryProfile } from "../../src/shared/library-profiles";
import { findLibraryProblem } from "./library-checks";
import { createInitialRegistry, type LibraryRegistry } from "./registry-format";

const NOW = "2026-12-25T10:00:00.000Z";
const isWindows = process.platform === "win32";
const USER_DATA = isWindows ? "C:\\Users\\me\\data" : "/home/me/data";
const OTHER_OS_FOLDER = isWindows ? "/mnt/libraries/second" : "D:\\Libraries\\second";

function registryWithSecond(activeLibraryId: string, changes: Partial<LibraryProfile>): LibraryRegistry {
  const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
  const second: LibraryProfile = {
    id: "second",
    name: "Documents",
    dataDir: "libraries/second",
    createdAt: NOW,
    initializedAt: null,
    removedAt: null,
    ...changes,
  };
  return { ...initial, activeLibraryId, libraries: [...initial.libraries, second] };
}

describe("findLibraryProblem", () => {
  it.each(["default", "second"])("finds nothing in a good list with %s active", (activeLibraryId) => {
    expect(findLibraryProblem(USER_DATA, registryWithSecond(activeLibraryId, {}))).toBeNull();
  });

  it.each([null, NOW])("reports a shared folder, also of a removed library (%s)", (removedAt) => {
    const registry = registryWithSecond("default", { dataDir: `${USER_DATA}/`, removedAt });
    expect(findLibraryProblem(USER_DATA, registry)).toBe(
      `The libraries "My library" and "Documents" use the same folder: ${USER_DATA}/. Nothing was changed.`,
    );
  });

  it("reports the folder of another OS, only for the active library", () => {
    const changes = { dataDir: OTHER_OS_FOLDER };
    expect(findLibraryProblem(USER_DATA, registryWithSecond("second", changes))).toBe(
      `The folder of the library "Documents" cannot be used on this computer: ${OTHER_OS_FOLDER}. Nothing was changed.`,
    );
    expect(findLibraryProblem(USER_DATA, registryWithSecond("default", changes))).toBeNull();
  });
});
