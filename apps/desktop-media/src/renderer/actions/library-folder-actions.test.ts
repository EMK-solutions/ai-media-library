// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { createElement } from "react";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import { installLibraryApi, renderWithStore, testLibrary } from "../components/library-profiles/library-ui-test-helpers";
import { LibraryDialogs } from "../components/library-profiles/LibraryDialogs";
import { createDesktopStore, type DesktopStore } from "../stores/desktop-store";
import { addLibraryFolder, type LibraryFolderDeps } from "./library-folder-actions";

const BLOCKED = 'This folder is already in the library "Documents".';

function folderApi(picked: string | null = "/photos") {
  const libraries = installLibraryApi([testLibrary("default", "My library")]);
  const api = {
    selectLibraryFolder: vi.fn(async () => picked),
    scanFolderMetadata: vi.fn<LibraryFolderDeps["api"]["scanFolderMetadata"]>(async () => ({
      jobId: "scan",
      total: 0,
    })),
    libraryProfiles: libraries,
  };
  return { api, libraries };
}

function setScanOnAdd(store: DesktopStore, value: boolean): void {
  store.setState((s) => {
    s.folderScanningSettings.runFullMetadataScanWhenLibraryRootAdded = value;
  });
}

const roots = (store: DesktopStore): string[] => store.getState().libraryRoots;
const dialog = (store: DesktopStore) => store.getState().libraryProfiles.dialog;

describe("addLibraryFolder", () => {
  afterEach(cleanup);

  it("does nothing when choosing is cancelled", async () => {
    const { api, libraries } = folderApi(null);
    const store = createDesktopStore();
    await addLibraryFolder({ store, api });
    expect(libraries.checkFolder).not.toHaveBeenCalled();
    expect(roots(store)).toEqual([]);
    expect(dialog(store)).toBeNull();
  });

  it.each([true, false])("checks and adds the folder, with scan on add %s", async (scan) => {
    const { api, libraries } = folderApi();
    const store = createDesktopStore();
    setScanOnAdd(store, scan);
    await addLibraryFolder({ store, api });
    expect(libraries.checkFolder).toHaveBeenCalledWith("/photos");
    expect(roots(store)).toEqual(["/photos"]);
    expect(api.scanFolderMetadata.mock.calls).toEqual(
      scan ? [[{ folderPath: "/photos", recursive: true, scanScope: "full" }]] : [],
    );
    expect(dialog(store)).toBeNull();
  });

  it("asks before it adds", async () => {
    const { api, libraries } = folderApi();
    const store = createDesktopStore();
    libraries.checkFolder.mockImplementation(async () => {
      expect(roots(store)).toEqual([]);
      return { ok: true };
    });
    await addLibraryFolder({ store, api });
    expect(roots(store)).toEqual(["/photos"]);
  });

  it.each([
    ["a refused folder", BLOCKED, false],
    ["a rejected check", LIBRARY_TEXT.noAnswer, true],
  ])("opens the dialog for %s, and adds and scans nothing", async (_name, message, rejects) => {
    const { api, libraries } = folderApi();
    const store = createDesktopStore();
    setScanOnAdd(store, true);
    if (rejects) libraries.checkFolder.mockRejectedValue(new Error("gone"));
    else libraries.checkFolder.mockResolvedValue({ ok: false, message });
    await addLibraryFolder({ store, api });
    expect(dialog(store)).toEqual({ kind: "folder-blocked", message });
    expect(roots(store)).toEqual([]);
    expect(api.scanFolderMetadata).not.toHaveBeenCalled();
  });

  describe("while the records of a folder are deleted", () => {
    const setDeleting = (store: DesktopStore, busy: boolean): void =>
      store.setState((s) => {
        s.removeFolderDialog = {
          folderPath: "/old",
          itemCount: 1,
          deleteRecords: true,
          runningWork: [],
          busy,
          progress: null,
          error: null,
        };
      });

    it("does not ask for a folder", async () => {
      const { api } = folderApi();
      const store = createDesktopStore();
      setDeleting(store, true);
      await addLibraryFolder({ store, api });
      expect(api.selectLibraryFolder).not.toHaveBeenCalled();
      expect(roots(store)).toEqual([]);
      setDeleting(store, false);
      await addLibraryFolder({ store, api });
      expect(roots(store)).toEqual(["/photos"]);
    });

    it.each(["choosing", "checking"])("says so when the deletion started during the %s", async (step) => {
      const { api, libraries } = folderApi();
      const store = createDesktopStore();
      setScanOnAdd(store, true);
      if (step === "choosing") {
        api.selectLibraryFolder.mockImplementation(async () => {
          setDeleting(store, true);
          return "/photos";
        });
      } else {
        libraries.checkFolder.mockImplementation(async () => {
          setDeleting(store, true);
          return { ok: true };
        });
      }
      await addLibraryFolder({ store, api });
      expect(dialog(store)).toEqual({ kind: "folder-blocked", message: LIBRARY_TEXT.blockedByDeletion, isForNow: true });
      expect(roots(store)).toEqual([]);
      expect(api.scanFolderMetadata).not.toHaveBeenCalled();
    });
  });

  it("ignores a second call while one runs, until it was added, cancelled or failed", async () => {
    const { api } = folderApi();
    const store = createDesktopStore();
    const add = (): Promise<void> => addLibraryFolder({ store, api });

    await Promise.all([add(), add()]);
    expect(api.selectLibraryFolder).toHaveBeenCalledTimes(1);
    expect(roots(store)).toEqual(["/photos"]);

    api.selectLibraryFolder.mockResolvedValueOnce(null);
    await add();
    api.selectLibraryFolder.mockRejectedValueOnce(new Error("no window"));
    await expect(add()).rejects.toThrow("no window");
    api.selectLibraryFolder.mockResolvedValueOnce("/other");
    await add();
    expect(api.selectLibraryFolder).toHaveBeenCalledTimes(4);
    expect(roots(store)).toEqual(["/photos", "/other"]);
  });

  it("opens the picker again for \"Choose another folder\"", async () => {
    const { api, libraries } = folderApi();
    libraries.checkFolder.mockResolvedValueOnce({ ok: false, message: BLOCKED });
    let deps: LibraryFolderDeps | null = null;
    const view = renderWithStore(
      createElement(LibraryDialogs, {
        onChooseFolder: () => {
          if (deps) void addLibraryFolder(deps);
        },
      }),
    );
    deps = { store: view.store(), api };
    await act(() => addLibraryFolder({ store: view.store(), api }));
    expect(screen.getByRole("dialog")).toHaveProperty("textContent", expect.stringContaining(BLOCKED));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: LIBRARY_TEXT.chooseAnother }));
    });
    expect(api.selectLibraryFolder).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(roots(view.store())).toEqual(["/photos"]);
  });
});
