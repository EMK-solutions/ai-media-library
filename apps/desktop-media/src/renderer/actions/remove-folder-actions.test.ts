import { afterEach, describe, expect, it, vi } from "vitest";
import type { CountFolderRecordsResult, ForgetFolderRecordsResult } from "../../shared/folder-records-ipc";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import { createDesktopStore } from "../stores/desktop-store";
import { createRemoveFolderActions } from "./remove-folder-actions";
import { fakeFolderRecords, refusedForWork, runningJobs } from "./remove-folder-test-helpers";

const PHOTOS = "/photos";
const OTHER = "/other";
const BUSY_FILES: ForgetFolderRecordsResult = { ok: false, reason: "files-busy", message: "A file is being written." };

function setup(itemCount = 12) {
  const api = fakeFolderRecords(itemCount);
  const store = createDesktopStore({
    libraryRoots: [PHOTOS, OTHER],
    folderStatusProgressByPath: { [PHOTOS]: {}, [OTHER]: {} },
    semanticResults: [{}] as never,
    semanticStatus: "1 result",
  });
  const actions = createRemoveFolderActions({ store, api });
  return {
    ...api,
    ...api.folderRecords,
    store,
    actions,
    dialog: () => store.getState().removeFolderDialog,
    roots: () => store.getState().libraryRoots,
    /** Opens the dialog and switches the choice on. */
    openWithChoice: async () => {
      await actions.requestRemoveFolder(PHOTOS);
      actions.setDeleteRecords(true);
    },
  };
}

function pending<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("requestRemoveFolder", () => {
  afterEach(() => vi.restoreAllMocks());

  it("asks when the app has records, with the choice off", async () => {
    const { actions, count, dialog, roots } = setup();
    await actions.requestRemoveFolder(PHOTOS);
    expect(count).toHaveBeenCalledWith({ folderPath: PHOTOS, keptFolders: [OTHER] });
    expect(dialog()).toEqual({
      folderPath: PHOTOS,
      itemCount: 12,
      deleteRecords: false,
      runningWork: [],
      busy: false,
      progress: null,
      error: null,
    });
    expect(roots()).toEqual([PHOTOS, OTHER]);
  });

  it("starts with the choice off again after it was on and cancelled", async () => {
    const { actions, dialog, openWithChoice } = setup();
    await openWithChoice();
    actions.closeRemoveFolderDialog();
    expect(dialog()).toBeNull();
    await actions.requestRemoveFolder(PHOTOS);
    expect(dialog()?.deleteRecords).toBe(false);
  });

  it.each<[string, () => Promise<CountFolderRecordsResult>, number]>([
    ["no records", async () => ({ ok: true, itemCount: 0 }), 0],
    ["a failed count", async () => ({ ok: false, message: "No." }), 1],
    ["a rejected count", () => Promise.reject(new Error("gone")), 1],
  ])("removes the folder at once with %s", async (_name, answer, logged) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { actions, count, forget, dialog, roots } = setup();
    count.mockImplementation(answer);
    await actions.requestRemoveFolder(PHOTOS);
    expect(roots()).toEqual([OTHER]);
    expect(dialog()).toBeNull();
    expect(forget).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(logged);
  });

  it("does not ask below a library dialog that was opened while it counted", async () => {
    const { actions, count, dialog, roots, store } = setup();
    const answer = pending<CountFolderRecordsResult>();
    count.mockImplementation(() => answer.promise);
    const request = actions.requestRemoveFolder(PHOTOS);
    store.setState((state) => {
      state.libraryProfiles.dialog = { kind: "create" };
    });
    answer.resolve({ ok: true, itemCount: 12 });
    await request;
    expect(dialog()).toBeNull();
    expect(roots()).toEqual([PHOTOS, OTHER]);
  });

  it("does nothing while it counts and while the dialog is open", async () => {
    const { actions, count, dialog, roots } = setup();
    await Promise.all([actions.requestRemoveFolder(PHOTOS), actions.requestRemoveFolder(OTHER)]);
    await actions.requestRemoveFolder(OTHER);
    expect(count).toHaveBeenCalledOnce();
    expect(dialog()?.folderPath).toBe(PHOTOS);
    expect(roots()).toEqual([PHOTOS, OTHER]);
  });
});

describe("confirmRemoveFolder", () => {
  afterEach(() => vi.restoreAllMocks());

  it("does nothing without a dialog", async () => {
    const { actions, forget, roots } = setup();
    await actions.confirmRemoveFolder();
    expect(forget).not.toHaveBeenCalled();
    expect(roots()).toEqual([PHOTOS, OTHER]);
  });

  it("never asks the main process to delete without the choice", async () => {
    const { actions, forget, onProgress, dialog, roots, store } = setup();
    await actions.requestRemoveFolder(PHOTOS);
    actions.setDeleteRecords(true);
    actions.setDeleteRecords(false);
    await actions.confirmRemoveFolder();
    expect(forget).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
    expect(roots()).toEqual([OTHER]);
    expect(dialog()).toBeNull();
    // As before: the status stays, because the records do.
    expect(Object.keys(store.getState().folderStatusProgressByPath)).toEqual([PHOTOS, OTHER]);
  });

  it("removes the folder only after its records were deleted, and shows the progress", async () => {
    const { actions, forget, dialog, roots, store, sendProgress, listeners, openWithChoice } = setup();
    const answer = pending<ForgetFolderRecordsResult>();
    forget.mockReturnValue(answer.promise);
    await openWithChoice();
    // A folder that was added after the count is kept too.
    store.getState().addLibraryRoot("/new");
    const confirmed = actions.confirmRemoveFolder();
    expect(forget).toHaveBeenCalledWith({ folderPath: PHOTOS, keptFolders: [OTHER, "/new"] }, undefined);
    expect(dialog()).toMatchObject({ busy: true, progress: null });
    sendProgress(5, 12);
    expect(dialog()?.progress).toEqual({ deletedCount: 5, totalCount: 12 });
    expect(roots()).toContain(PHOTOS);

    answer.resolve({ ok: true, itemCount: 12 });
    await confirmed;
    expect(roots()).toEqual([OTHER, "/new"]);
    expect(dialog()).toBeNull();
    expect(Object.keys(store.getState().folderStatusProgressByPath)).toEqual([OTHER]);
    expect(listeners.size).toBe(0);
  });

  it("ignores every action while it deletes", async () => {
    const { actions, count, forget, dialog, openWithChoice } = setup();
    const answer = pending<ForgetFolderRecordsResult>();
    forget.mockReturnValue(answer.promise);
    await openWithChoice();
    const confirmed = actions.confirmRemoveFolder();
    actions.setDeleteRecords(false);
    actions.closeRemoveFolderDialog();
    await actions.confirmRemoveFolder();
    await actions.requestRemoveFolder(OTHER);
    expect(dialog()).toMatchObject({ folderPath: PHOTOS, deleteRecords: true, busy: true });
    expect(count).toHaveBeenCalledOnce();
    expect(forget).toHaveBeenCalledOnce();
    answer.resolve({ ok: true, itemCount: 12 });
    await confirmed;
  });

  it("lists running work and stops it only after the second confirm", async () => {
    const { actions, forget, dialog, roots, listeners, openWithChoice } = setup();
    forget.mockResolvedValueOnce(refusedForWork(2));
    await openWithChoice();
    await actions.confirmRemoveFolder();
    expect(forget.mock.lastCall?.[1]).toBeUndefined();
    expect(dialog()).toMatchObject({ runningWork: runningJobs(2), busy: false, error: null });
    expect(roots()).toContain(PHOTOS);
    expect(listeners.size).toBe(0);

    await actions.confirmRemoveFolder();
    expect(forget.mock.lastCall?.[1]).toEqual({ stopRunningWork: true });
    expect(roots()).toEqual([OTHER]);
  });

  it.each<[string, () => Promise<ForgetFolderRecordsResult>, string]>([
    ["a refusal", async () => BUSY_FILES, "A file is being written."],
    ["no answer", () => Promise.reject(new Error("gone")), LIBRARY_TEXT.noAnswer],
  ])("keeps the folder and shows the error after %s", async (_name, answer, message) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { actions, forget, dialog, roots, listeners, openWithChoice } = setup();
    forget.mockImplementationOnce(answer);
    await openWithChoice();
    await actions.confirmRemoveFolder();
    expect(dialog()).toMatchObject({ error: message, busy: false, deleteRecords: true });
    expect(roots()).toEqual([PHOTOS, OTHER]);
    expect(listeners.size).toBe(0);

    await actions.confirmRemoveFolder();
    expect(roots()).toEqual([OTHER]);
  });

  it.each<[string, CountFolderRecordsResult, number]>([
    ["the new number", { ok: true, itemCount: 7 }, 7],
    ["the old number when the new one is not known", { ok: false, message: "No." }, 12],
  ])("shows %s after a part was deleted, and stays busy until then", async (_name, answer, expected) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { actions, count, forget, dialog, roots, store, openWithChoice } = setup();
    forget.mockResolvedValueOnce({ ok: false, reason: "failed", message: "Some are gone.", deletedCount: 5 });
    await openWithChoice();
    count.mockImplementationOnce(async () => {
      expect(dialog()).toMatchObject({ busy: true });
      return answer;
    });
    await actions.confirmRemoveFolder();
    expect(dialog()).toMatchObject({ itemCount: expected, error: "Some are gone.", busy: false, deleteRecords: true });
    expect(roots()).toContain(PHOTOS);
    // They can show deleted items.
    expect(store.getState()).toMatchObject({ semanticResults: [], semanticStatus: null });
  });

  it("does not count again and keeps the search results when nothing was deleted", async () => {
    const { actions, count, forget, store, openWithChoice } = setup();
    forget.mockResolvedValueOnce(BUSY_FILES);
    await openWithChoice();
    await actions.confirmRemoveFolder();
    expect(count).toHaveBeenCalledOnce();
    expect(store.getState().semanticResults).toHaveLength(1);
  });

  it("forgets the running work and the error when the choice changes", async () => {
    const { actions, forget, dialog, openWithChoice } = setup();
    forget.mockResolvedValueOnce(refusedForWork(1)).mockResolvedValueOnce(BUSY_FILES);
    await openWithChoice();
    await actions.confirmRemoveFolder();
    await actions.confirmRemoveFolder();
    expect(dialog()).toMatchObject({ runningWork: runningJobs(1), error: "A file is being written." });
    actions.setDeleteRecords(false);
    expect(dialog()).toMatchObject({ deleteRecords: false, runningWork: [], error: null });
    actions.setDeleteRecords(true);
    await actions.confirmRemoveFolder();
    expect(forget.mock.lastCall?.[1]).toBeUndefined();
  });
});
