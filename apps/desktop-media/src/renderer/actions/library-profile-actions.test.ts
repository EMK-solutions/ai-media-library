import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  LibraryProfileFailure,
  LibraryProfileListResult,
  LibraryProfileResult,
  LibraryProfilesDesktopApi,
  SwitchLibraryResult,
} from "../../shared/library-profile-ipc";
import {
  createLibrary,
  listLibraries,
  removeLibrary,
  renameLibrary,
  reopenLibrary,
  restoreLibrary,
  switchLibrary,
} from "./library-profile-actions";

const libraryProfiles = {
  list: vi.fn<LibraryProfilesDesktopApi["list"]>(),
  getOpenLibraryId: vi.fn<LibraryProfilesDesktopApi["getOpenLibraryId"]>(),
  create: vi.fn<LibraryProfilesDesktopApi["create"]>(),
  rename: vi.fn<LibraryProfilesDesktopApi["rename"]>(),
  remove: vi.fn<LibraryProfilesDesktopApi["remove"]>(),
  restore: vi.fn<LibraryProfilesDesktopApi["restore"]>(),
  switchTo: vi.fn<LibraryProfilesDesktopApi["switchTo"]>(),
  reopen: vi.fn<LibraryProfilesDesktopApi["reopen"]>(),
  getNotices: vi.fn<LibraryProfilesDesktopApi["getNotices"]>(async () => []),
  checkFolder: vi.fn<LibraryProfilesDesktopApi["checkFolder"]>(async () => ({ ok: true })),
};
const api = { libraryProfiles };

const SAVED: LibraryProfileResult = {
  ok: true,
  library: {
    id: "lib-1",
    name: "Documents",
    folderPath: "/data/libraries/lib-1",
    createdAt: "2026-12-26T00:00:00.000Z",
    removedAt: null,
    isDefault: false,
    isOpen: false,
  },
};
const FAILURE: LibraryProfileFailure = {
  ok: false,
  reason: "unknown-library",
  message: "This library is no longer in the list.",
};

describe("library-profile-actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("listLibraries returns the list", async () => {
    const result: LibraryProfileListResult = { ok: true, libraries: [SAVED.library], canAddLibrary: true };
    libraryProfiles.list.mockResolvedValue(result);
    expect(await listLibraries(api)).toBe(result);
  });

  it("createLibrary passes the name", async () => {
    libraryProfiles.create.mockResolvedValue(SAVED);
    expect(await createLibrary(api, "Documents")).toBe(SAVED);
    expect(libraryProfiles.create).toHaveBeenCalledExactlyOnceWith("Documents");
  });

  it("renameLibrary passes the library and the name", async () => {
    libraryProfiles.rename.mockResolvedValue(SAVED);
    expect(await renameLibrary(api, "lib-1", "Documents")).toBe(SAVED);
    expect(libraryProfiles.rename).toHaveBeenCalledExactlyOnceWith("lib-1", "Documents");
  });

  it("removeLibrary passes the library", async () => {
    libraryProfiles.remove.mockResolvedValue(SAVED);
    expect(await removeLibrary(api, "lib-1")).toBe(SAVED);
    expect(libraryProfiles.remove).toHaveBeenCalledExactlyOnceWith("lib-1");
  });

  it.each([undefined, "New name"])("restoreLibrary passes the library and the name %s", async (name) => {
    libraryProfiles.restore.mockResolvedValue(SAVED);
    expect(await restoreLibrary(api, "lib-1", name)).toBe(SAVED);
    expect(libraryProfiles.restore).toHaveBeenCalledExactlyOnceWith("lib-1", name);
  });

  it.each([undefined, { stopRunningWork: true }])("switchLibrary passes the options %o", async (options) => {
    libraryProfiles.switchTo.mockResolvedValue({ ok: true });
    expect(await switchLibrary(api, "lib-1", options)).toEqual({ ok: true });
    expect(libraryProfiles.switchTo).toHaveBeenCalledExactlyOnceWith("lib-1", options);
  });

  it("switchLibrary returns the running work", async () => {
    const result: SwitchLibraryResult = {
      ok: false,
      reason: "running-work",
      message: "Switching stops the work that is running.",
      runningWork: [{ id: "job-1", kind: "job", label: "Analyze photos", state: "running" }],
    };
    libraryProfiles.switchTo.mockResolvedValue(result);
    expect(await switchLibrary(api, "lib-1")).toBe(result);
  });

  it("reopenLibrary returns the result", async () => {
    libraryProfiles.reopen.mockResolvedValue({ ok: true });
    expect(await reopenLibrary(api)).toEqual({ ok: true });
    expect(libraryProfiles.reopen).toHaveBeenCalledOnce();
  });

  it("returns failures unchanged", async () => {
    for (const method of ["list", "create", "rename", "remove", "restore", "switchTo", "reopen"] as const) {
      libraryProfiles[method].mockResolvedValue(FAILURE);
    }
    const results = await Promise.all([
      listLibraries(api),
      createLibrary(api, "Documents"),
      renameLibrary(api, "lib-1", "Documents"),
      removeLibrary(api, "lib-1"),
      restoreLibrary(api, "lib-1"),
      switchLibrary(api, "lib-1"),
      reopenLibrary(api),
    ]);
    for (const result of results) {
      expect(result).toBe(FAILURE);
    }
  });
});
