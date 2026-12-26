import { describe, expect, it, vi } from "vitest";
import type { LibraryProfilesDesktopApi, LibraryProfileSummary } from "../../shared/library-profile-ipc";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import { createDesktopStore } from "../stores/desktop-store";
import { createLibraryUiActions } from "./library-ui-actions";

function library(id: string, name: string, extra?: Partial<LibraryProfileSummary>): LibraryProfileSummary {
  return {
    id,
    name,
    folderPath: `/data/${id}`,
    createdAt: "2026-01-01T00:00:00.000Z",
    removedAt: null,
    isDefault: id === "default",
    isOpen: id === "default",
    ...extra,
  };
}

const main = library("default", "My library");
const docs = library("docs", "Documents");
const work = [{ id: "j1", kind: "job" as const, label: "Face detection", state: "running" as const }];
const running = { ok: false as const, reason: "running-work" as const, message: "Busy.", runningWork: work };
const filesBusy = { ok: false as const, reason: "files-busy" as const, message: "Files are being written." };
const taken = {
  ok: false as const,
  reason: "invalid-name" as const,
  message: "This name is taken.",
  nameProblem: "duplicate" as const,
};

function setup() {
  let libraries = [main, docs];
  const listed = () => ({ ok: true as const, libraries, canAddLibrary: true });
  const api = {
    list: vi.fn<LibraryProfilesDesktopApi["list"]>(async () => listed()),
    getOpenLibraryId: vi.fn<LibraryProfilesDesktopApi["getOpenLibraryId"]>(async () => "default"),
    create: vi.fn<LibraryProfilesDesktopApi["create"]>(async (name) => {
      const created = library("new", name);
      libraries = [...libraries, created];
      return { ok: true, library: created };
    }),
    rename: vi.fn<LibraryProfilesDesktopApi["rename"]>(async () => ({ ok: true, library: docs })),
    remove: vi.fn<LibraryProfilesDesktopApi["remove"]>(async () => ({ ok: true, library: docs })),
    restore: vi.fn<LibraryProfilesDesktopApi["restore"]>(async () => ({ ok: true, library: docs })),
    switchTo: vi.fn<LibraryProfilesDesktopApi["switchTo"]>(async () => ({ ok: true })),
    reopen: vi.fn<LibraryProfilesDesktopApi["reopen"]>(async () => ({ ok: true })),
    getNotices: vi.fn<LibraryProfilesDesktopApi["getNotices"]>(async () => []),
    checkFolder: vi.fn<LibraryProfilesDesktopApi["checkFolder"]>(async () => ({ ok: true })),
  };
  const store = createDesktopStore();
  const actions = createLibraryUiActions({ store, api: { libraryProfiles: api } });
  const state = () => store.getState().libraryProfiles;
  const names = () => {
    const { list } = state();
    return list.status === "ready" ? list.libraries.map((item) => item.name) : [];
  };
  return { api, store, actions, state, names };
}

describe("loadLibraries", () => {
  it("shows the list, and keeps it during a refresh", async () => {
    const { api, actions, state, names } = setup();
    expect(state().list).toEqual({ status: "loading" });
    await actions.loadLibraries();
    expect(names()).toEqual(["My library", "Documents"]);

    let answer: (value: Awaited<ReturnType<LibraryProfilesDesktopApi["list"]>>) => void = () => {};
    api.list.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const refresh = actions.loadLibraries();
    expect(names()).toEqual(["My library", "Documents"]);
    answer({ ok: true, libraries: [main], canAddLibrary: true });
    await refresh;
    expect(names()).toEqual(["My library"]);
  });

  it("keeps the message of a failure, and has its own for a rejected call", async () => {
    const { api, actions, state } = setup();
    api.list.mockResolvedValueOnce({ ok: false, reason: "list-unavailable", message: "Damaged list." });
    await actions.loadLibraries();
    expect(state().list).toEqual({ status: "failed", message: "Damaged list." });

    api.list.mockRejectedValueOnce(new Error("gone"));
    await actions.loadLibraries();
    expect(state().list).toEqual({ status: "failed", message: LIBRARY_TEXT.noAnswer });
  });
});

describe("dialogs", () => {
  it("starts the name field from the dialog", () => {
    const { actions, state } = setup();
    actions.openDialog({ kind: "rename", library: docs });
    expect(state().nameDraft).toBe("Documents");
    actions.openDialog({ kind: "create" });
    expect(state().nameDraft).toBe("");
    actions.openDialog({ kind: "restore", library: docs });
    expect(state().nameDraft).toBe("Documents");
  });

  it("renames with the typed name, then loads the list and closes", async () => {
    const { api, actions, state, names } = setup();
    actions.openDialog({ kind: "rename", library: docs });
    actions.setNameDraft("Papers");
    await actions.confirmDialog();
    expect(api.rename).toHaveBeenCalledWith("docs", "Papers");
    expect(state()).toMatchObject({ dialog: null, busy: null, error: null });
    expect(names()).toHaveLength(2);
  });

  it("removes, then loads the list and closes", async () => {
    const { api, actions, state, names } = setup();
    actions.openDialog({ kind: "remove", library: docs });
    await actions.confirmDialog();
    expect(api.remove).toHaveBeenCalledWith("docs");
    expect(state()).toMatchObject({ dialog: null, busy: null });
    expect(names()).toHaveLength(2);
  });

  it("restores with the typed name, then loads the list and closes", async () => {
    const { api, actions, state, names } = setup();
    actions.openDialog({ kind: "restore", library: docs });
    actions.setNameDraft("Old documents");
    await actions.confirmDialog();
    expect(api.restore).toHaveBeenCalledWith("docs", "Old documents");
    expect(state()).toMatchObject({ dialog: null, busy: null });
    expect(names()).toHaveLength(2);
  });

  it("closes the blocked folder message without a call", async () => {
    const { api, actions, state } = setup();
    actions.openDialog({ kind: "folder-blocked", message: "Taken." });
    await actions.confirmDialog();
    expect(state().dialog).toBeNull();
    expect(api.list).not.toHaveBeenCalled();
  });

  it("forgets the error when it closes, and clears a name problem on typing", async () => {
    const { api, actions, state } = setup();
    api.rename.mockResolvedValue(taken);
    actions.openDialog({ kind: "rename", library: docs });
    await actions.confirmDialog();
    expect(state().error).toEqual({ message: taken.message, isNameProblem: true });
    actions.setNameDraft("Other");
    expect(state().error).toBeNull();

    await actions.confirmDialog();
    actions.closeDialog();
    expect(state()).toMatchObject({ dialog: null, error: null });
  });
});

describe("create", () => {
  it("opens the new library at once, and is busy all the way", async () => {
    const { api, store, actions, state, names } = setup();
    actions.openDialog({ kind: "create" });
    actions.setNameDraft("Trips");
    const seen: (string | null)[] = [];
    store.subscribe((next) => seen.push(next.libraryProfiles.busy));
    await actions.confirmDialog();

    expect(api.create).toHaveBeenCalledWith("Trips");
    expect(api.switchTo).toHaveBeenCalledWith("new", undefined);
    expect(seen).not.toContain(null);
    expect(state()).toMatchObject({ busy: "restarting", dialog: { kind: "switch", runningWork: [] } });
    expect(names()).toContain("Trips");
  });

  it.each([
    ["running work", running, work, null],
    ["files busy", filesBusy, [], { message: filesBusy.message, isNameProblem: false }],
  ])("keeps the library when the switch is refused: %s", async (_case, refusal, runningWork, error) => {
    const { api, actions, state, names } = setup();
    api.switchTo.mockResolvedValue(refusal);
    actions.openDialog({ kind: "create" });
    actions.setNameDraft("Trips");
    await actions.confirmDialog();
    expect(state()).toMatchObject({ busy: null, error, dialog: { kind: "switch", runningWork } });

    actions.closeDialog();
    expect(state().dialog).toBeNull();
    expect(names()).toContain("Trips");
  });
});

describe("switch, open and retry", () => {
  it("asks again for running work, then stays busy until the app is gone", async () => {
    const { api, actions, state } = setup();
    api.switchTo.mockResolvedValueOnce(running);
    actions.openDialog({ kind: "switch", library: docs, runningWork: [] });
    await actions.confirmDialog();
    expect(api.switchTo).toHaveBeenLastCalledWith("docs", undefined);
    expect(state()).toMatchObject({ busy: null, error: null, dialog: { runningWork: work } });

    await actions.confirmDialog();
    expect(api.switchTo).toHaveBeenLastCalledWith("docs", { stopRunningWork: true });
    expect(state()).toMatchObject({ busy: "restarting", dialog: { kind: "switch" } });
  });

  it("opens a library without asking", async () => {
    const { api, actions, state } = setup();
    await actions.openLibraryNow("docs");
    expect(api.switchTo).toHaveBeenCalledWith("docs", { stopRunningWork: true });
    expect(state().busy).toBe("restarting");
  });

  it("reopens the library", async () => {
    const { api, actions, state } = setup();
    await actions.retryOpen();
    expect(api.reopen).toHaveBeenCalledOnce();
    expect(state().busy).toBe("restarting");
  });
});

describe("busy", () => {
  it("sends one request for two calls, and keeps the dialog", async () => {
    const { api, actions, state } = setup();
    actions.openDialog({ kind: "remove", library: docs });
    const first = actions.confirmDialog();
    const second = actions.confirmDialog();
    const others = [actions.restoreLibrary(docs), actions.openLibraryNow("docs"), actions.retryOpen()];
    actions.closeDialog();
    actions.openDialog({ kind: "create" });
    expect(state()).toMatchObject({ busy: "saving", dialog: { kind: "remove" } });

    await Promise.all([first, second, ...others]);
    expect(api.remove).toHaveBeenCalledOnce();
    expect(api.restore).not.toHaveBeenCalled();
    expect(api.switchTo).not.toHaveBeenCalled();
    expect(api.reopen).not.toHaveBeenCalled();
  });
});

describe("restoreLibrary", () => {
  it("restores at once", async () => {
    const { api, actions, state, names } = setup();
    await actions.restoreLibrary(docs);
    expect(api.restore).toHaveBeenCalledWith("docs", undefined);
    expect(state()).toMatchObject({ dialog: null, busy: null, error: null });
    expect(names()).toHaveLength(2);
  });

  it("asks for another name when the old one is taken", async () => {
    const { api, actions, state } = setup();
    api.restore.mockResolvedValueOnce(taken);
    await actions.restoreLibrary(docs);
    expect(state()).toMatchObject({
      busy: null,
      dialog: { kind: "restore", library: docs },
      nameDraft: "Documents",
      error: { message: taken.message, isNameProblem: true },
    });
  });

  it("keeps other failures without a dialog", async () => {
    const { api, actions, state } = setup();
    api.restore.mockResolvedValueOnce({ ok: false, reason: "save-failed", message: "Not saved." });
    await actions.restoreLibrary(docs);
    expect(state()).toMatchObject({ dialog: null, busy: null, error: { message: "Not saved." } });
  });
});

describe("failures", () => {
  it("shows the message, ends busy and loads the list again", async () => {
    const { api, actions, state } = setup();
    api.reopen.mockResolvedValueOnce(filesBusy);
    await actions.retryOpen();
    expect(state()).toMatchObject({ busy: null, error: { message: filesBusy.message } });
    expect(api.list).toHaveBeenCalledOnce();
  });

  it.each(["create", "rename", "switch"] as const)("says when a %s call is rejected", async (kind) => {
    const { api, actions, state } = setup();
    const rejected = async (): Promise<never> => {
      throw new Error("gone");
    };
    api.create.mockImplementationOnce(rejected);
    api.rename.mockImplementationOnce(rejected);
    api.switchTo.mockImplementationOnce(rejected);
    if (kind === "create") actions.openDialog({ kind });
    else if (kind === "rename") actions.openDialog({ kind, library: docs });
    else actions.openDialog({ kind, library: docs, runningWork: [] });
    await actions.confirmDialog();
    expect(state()).toMatchObject({
      busy: null,
      dialog: { kind },
      error: { message: LIBRARY_TEXT.noAnswer, isNameProblem: false },
    });
    expect(api.list).toHaveBeenCalledOnce();
  });
});

describe("management request", () => {
  it("is set and cleared", () => {
    const { actions, state } = setup();
    actions.requestManagement();
    expect(state().managementRequested).toBe(true);
    actions.clearManagementRequest();
    expect(state().managementRequested).toBe(false);
  });
});
