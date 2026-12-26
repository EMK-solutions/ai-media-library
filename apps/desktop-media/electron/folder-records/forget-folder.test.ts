import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderRecordsRequest, ForgetFolderRecordsResult } from "../../src/shared/folder-records-ipc";
import type { RunningWorkItem } from "../../src/shared/library-profile-ipc";
import type { ForgetFolderOptions, ForgetFolderOutcome } from "../db/forget-folder-records";
import type { FolderScope } from "../lib/folder-scope";

const mocks = vi.hoisted(() => ({
  count: vi.fn<(scope: FolderScope) => number>(),
  forget: vi.fn<(folderPath: string, scope: FolderScope, options: ForgetFolderOptions) => Promise<ForgetFolderOutcome>>(),
  deleteCrops: vi.fn<(faceIds: ReadonlySet<string>) => Promise<void>>(),
  clearImages: vi.fn(),
  clearDescriptions: vi.fn(),
  clearSpeech: vi.fn(),
}));

vi.mock("../db/forget-folder-records", () => ({
  countFolderRecords: mocks.count,
  forgetFolderRecords: mocks.forget,
}));
vi.mock("../db/semantic-search", () => ({
  clearVectorCache: mocks.clearImages,
  clearDescriptionVectorCache: mocks.clearDescriptions,
}));
vi.mock("../db/speech-chunk-search", () => ({ clearSpeechVectorCache: mocks.clearSpeech }));
vi.mock("../face-crop", () => ({ deleteFaceCropFiles: mocks.deleteCrops }));
vi.mock("../ipc/state", () => ({ analyzedPhotosByFolder: new Map(), detectedFacesByFolder: new Map() }));

import { analyzedPhotosByFolder, detectedFacesByFolder } from "../ipc/state";
import { beginUserFileWrite, closeUserFileWrites, reopenUserFileWrites } from "../lib/user-file-writes";
import { countFolder, forgetFolder, type ForgetFolderDeps } from "./forget-folder";

const FOLDER = "D:\\Photos";
const REQUEST: FolderRecordsRequest = { folderPath: FOLDER, keptFolders: [] };
const JOB: RunningWorkItem = { id: "1", kind: "job", label: "Analyze photos", state: "running" };
const BROADCAST: RunningWorkItem = { id: "tv", kind: "tv-broadcast", label: "TV broadcast", state: "running" };
const DONE: ForgetFolderOutcome = { status: "done", itemCount: 3, deletedFaceIds: new Set(["face-1"]) };

const deps = {
  readStoredRoots: vi.fn<ForgetFolderDeps["readStoredRoots"]>(),
  isRootsListProtected: vi.fn<ForgetFolderDeps["isRootsListProtected"]>(),
  findRealPath: vi.fn<ForgetFolderDeps["findRealPath"]>(),
  findFolderIds: vi.fn<ForgetFolderDeps["findFolderIds"]>(),
  listRunningWork: vi.fn<ForgetFolderDeps["listRunningWork"]>(),
  stopRunningJobs: vi.fn<ForgetFolderDeps["stopRunningJobs"]>(),
};
const onProgress = vi.fn();

function forget(options = { stopRunningWork: false }, request = REQUEST): Promise<ForgetFolderRecordsResult> {
  return forgetFolder(request, options, deps, onProgress);
}

/** False while a token is out. Leaves writes open. */
async function areFileWritesIdle(): Promise<boolean> {
  const closing = closeUserFileWrites(0);
  await vi.advanceTimersByTimeAsync(0);
  reopenUserFileWrites();
  return closing;
}

/** After any answer, the token is back and the next call is not refused as a second one. */
async function expectNothingHeld(): Promise<void> {
  expect(await areFileWritesIdle()).toBe(true);
  mocks.forget.mockResolvedValue(DONE);
  deps.readStoredRoots.mockResolvedValue([FOLDER]);
  deps.isRootsListProtected.mockReturnValue(false);
  deps.listRunningWork.mockReturnValue([]);
  deps.stopRunningJobs.mockResolvedValue(true);
  expect(await forget()).toEqual({ ok: true, itemCount: 3 });
}

function expectNothingDeleted(): void {
  expect(mocks.forget).not.toHaveBeenCalled();
  expect(mocks.deleteCrops).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.count.mockReturnValue(7);
  mocks.forget.mockResolvedValue(DONE);
  mocks.deleteCrops.mockResolvedValue(undefined);
  deps.readStoredRoots.mockResolvedValue([FOLDER]);
  deps.isRootsListProtected.mockReturnValue(false);
  deps.findRealPath.mockResolvedValue(null);
  deps.findFolderIds.mockResolvedValue([]);
  deps.listRunningWork.mockReturnValue([]);
  deps.stopRunningJobs.mockResolvedValue(true);
  analyzedPhotosByFolder.clear();
  detectedFacesByFolder.clear();
});

afterEach(() => {
  reopenUserFileWrites();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("countFolder", () => {
  it("counts the items of the folder", async () => {
    expect(await countFolder(REQUEST, deps)).toEqual({ ok: true, itemCount: 7 });
    expect(mocks.count.mock.calls[0]![0].contains("D:\\Photos\\a.jpg")).toBe(true);
  });

  it("gives 0 without a look into the database when the stored list is not known", async () => {
    deps.isRootsListProtected.mockReturnValue(true);
    expect(await countFolder(REQUEST, deps)).toEqual({ ok: true, itemCount: 0 });

    deps.isRootsListProtected.mockReturnValue(false);
    deps.readStoredRoots.mockRejectedValue(new Error("EBUSY"));
    expect(await countFolder(REQUEST, deps)).toEqual({ ok: true, itemCount: 0 });
    expect(mocks.count).not.toHaveBeenCalled();
  });

  it("answers with a failure when the database fails", async () => {
    mocks.count.mockImplementation(() => {
      throw new Error("not open");
    });
    expect(await countFolder(REQUEST, deps)).toEqual({ ok: false, message: "The records could not be counted." });
  });
});

describe("kept folders", () => {
  async function readContains(stored: string[], sent: string[]): Promise<(target: string) => boolean> {
    deps.readStoredRoots.mockResolvedValue(stored);
    expect(await forget(undefined, { folderPath: FOLDER, keptFolders: sent })).toMatchObject({ ok: true });
    const scope = mocks.forget.mock.lastCall![1];
    await countFolder({ folderPath: FOLDER, keptFolders: sent }, deps);
    const countScope = mocks.count.mock.lastCall![0];
    return (target) => {
      expect(countScope.contains(target)).toBe(scope.contains(target));
      return scope.contains(target);
    };
  }

  it("are the stored and the sent ones, without the removed folder itself", async () => {
    const contains = await readContains([FOLDER, "D:\\Photos\\Stored"], [FOLDER, "D:\\Photos\\Sent"]);
    expect(contains("D:\\Photos\\a.jpg")).toBe(true);
    expect(contains("D:\\Photos\\Stored\\a.jpg")).toBe(false);
    expect(contains("D:\\Photos\\Sent\\a.jpg")).toBe(false);
  });

  it.each([
    ["stored", ["d:\\photos"], []],
    ["sent", [], ["d:\\photos"]],
  ])("protect everything with another spelling of the removed folder (%s)", async (_name, stored, sent) => {
    const contains = await readContains(stored, sent);
    expect(contains("D:\\Photos\\a.jpg")).toBe(false);
  });
});

it("counts and deletes with the real paths of the folders", async () => {
  deps.findRealPath.mockImplementation(async (folder) => (folder === FOLDER ? "E:\\Real" : folder));
  const request = { folderPath: FOLDER, keptFolders: ["E:\\Real\\Keep"] };
  await countFolder(request, deps);
  await forget(undefined, request);
  for (const scope of [mocks.count.mock.lastCall![0], mocks.forget.mock.lastCall![1]]) {
    expect(scope.contains("D:\\Photos\\a.jpg")).toBe(true);
    expect(scope.contains("D:\\Photos\\Keep\\a.jpg")).toBe(false);
  }
});

describe("a refusal", () => {
  it("comes when the stored list is protected after the read", async () => {
    deps.readStoredRoots.mockImplementation(async () => {
      deps.isRootsListProtected.mockReturnValue(true);
      return [];
    });
    expect(await forget({ stopRunningWork: true })).toEqual({
      ok: false,
      reason: "roots-not-saved",
      message: "The folder list could not be read, so nothing was deleted. Restart the app and try again.",
    });
    expect(deps.stopRunningJobs).not.toHaveBeenCalled();
    expectNothingDeleted();
    await expectNothingHeld();
  });

  it("comes when the stored list cannot be read", async () => {
    deps.readStoredRoots.mockRejectedValue(new Error("EBUSY"));
    expect(await forget({ stopRunningWork: true })).toMatchObject({ ok: false, reason: "roots-not-saved" });
    expect(deps.stopRunningJobs).not.toHaveBeenCalled();
    expectNothingDeleted();
    await expectNothingHeld();
  });

  it("lists the running jobs, without the TV broadcast, and stops nothing", async () => {
    deps.listRunningWork.mockReturnValue([JOB, BROADCAST]);
    expect(await forget()).toEqual({
      ok: false,
      reason: "running-work",
      message: "Deleting stops the work that is running.",
      runningWork: [JOB],
    });
    expect(deps.stopRunningJobs).not.toHaveBeenCalled();
    expectNothingDeleted();
    await expectNothingHeld();
  });

  it("comes when the work does not stop", async () => {
    deps.stopRunningJobs.mockResolvedValue(false);
    expect(await forget()).toEqual({
      ok: false,
      reason: "work-not-stopped",
      message: "The running work did not stop. Try again in a moment.",
    });
    expect(deps.stopRunningJobs).toHaveBeenCalledWith(30_000);
    expectNothingDeleted();
    await expectNothingHeld();
  });

  it("comes when a file is still being written after 30 seconds", async () => {
    const endWrite = beginUserFileWrite()!;
    const result = forget();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await result).toEqual({
      ok: false,
      reason: "files-busy",
      message: "A photo or video file is still being written. Try again in a moment.",
    });
    expectNothingDeleted();
    endWrite();
    await expectNothingHeld();
  });

  it("comes when the app is about to restart", async () => {
    await closeUserFileWrites(0);
    expect(await forget()).toEqual({ ok: false, reason: "restarting", message: "The app is restarting." });
    expectNothingDeleted();
    // The refusal must not open the writes again.
    expect(beginUserFileWrite()).toBeNull();
    reopenUserFileWrites();
    await expectNothingHeld();
  });
});

describe("the deletion", () => {
  it("stops, waits for file writes, takes the token and then deletes", async () => {
    const order: string[] = [];
    deps.stopRunningJobs.mockImplementation(async () => {
      order.push("stop");
      return true;
    });
    mocks.forget.mockImplementation(async () => {
      order.push((await areFileWritesIdle()) ? "delete without token" : "delete with token");
      return DONE;
    });
    const endWrite = beginUserFileWrite()!;
    const result = forget();
    await vi.advanceTimersByTimeAsync(1000);
    expect(order).toEqual(["stop"]);

    order.push("write ended");
    endWrite();
    expect(await result).toEqual({ ok: true, itemCount: 3 });
    expect(order).toEqual(["stop", "write ended", "delete with token"]);
    expect(mocks.deleteCrops).toHaveBeenCalledWith(new Set(["face-1"]));
    await expectNothingHeld();
  });

  it("stops jobs also when none is listed, and again in each round", async () => {
    mocks.forget.mockImplementation(async (_folderPath, _scope, options) => {
      expect(deps.stopRunningJobs).toHaveBeenCalledTimes(1);
      expect(await options.beforeRound()).toBe(true);
      expect(await options.beforeRound()).toBe(true);
      return DONE;
    });
    expect(await forget()).toMatchObject({ ok: true });
    expect(deps.stopRunningJobs.mock.calls).toEqual([[30_000], [30_000], [30_000]]);
  });

  it("stops listed jobs when that is wanted", async () => {
    deps.listRunningWork.mockReturnValue([JOB]);
    expect(await forget({ stopRunningWork: true })).toMatchObject({ ok: true });
  });

  it("goes on during a TV broadcast", async () => {
    deps.listRunningWork.mockReturnValue([BROADCAST]);
    expect(await forget()).toMatchObject({ ok: true });
  });

  it("makes a library switch wait until it is done", async () => {
    let finish: (outcome: ForgetFolderOutcome) => void = () => undefined;
    mocks.forget.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const result = forget();
    await vi.advanceTimersByTimeAsync(0);
    let isClosed = false;
    const closing = closeUserFileWrites(90_000).then((ended) => {
      isClosed = true;
      return ended;
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(isClosed).toBe(false);

    finish(DONE);
    expect(await closing).toBe(true);
    expect(await result).toMatchObject({ ok: true });
  });

  it("refuses a second call meanwhile, for any folder", async () => {
    let finish: (outcome: ForgetFolderOutcome) => void = () => undefined;
    mocks.forget.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const first = forget();
    expect(await forget(undefined, { folderPath: "D:\\Other", keptFolders: [] })).toEqual({
      ok: false,
      reason: "already-running",
      message: "Records of a folder are already being deleted.",
    });
    // The refused call must not clear the flag of the first one.
    expect(await forget()).toMatchObject({ reason: "already-running" });
    await vi.advanceTimersByTimeAsync(0);
    finish(DONE);
    expect(await first).toMatchObject({ ok: true });
    expect(mocks.forget).toHaveBeenCalledTimes(1);
    await expectNothingHeld();
  });

  it("passes the progress on", async () => {
    mocks.forget.mockImplementation(async (_folderPath, _scope, options) => {
      options.onProgress({ deletedCount: 50, totalCount: 120 });
      return DONE;
    });
    await forget();
    expect(onProgress.mock.calls).toEqual([[{ deletedCount: 50, totalCount: 120 }]]);
  });

  it.each([
    ["incomplete", "Not everything was deleted. Try again."],
    ["work-not-stopped", "The running work did not stop. Try again in a moment."],
    ["failed", "The records could not be deleted. Try again."],
  ] as const)("answers %s when nothing was deleted", async (status, message) => {
    const nothing = { itemCount: 0, deletedFaceIds: new Set<string>() };
    mocks.forget.mockResolvedValue({ status, error: new Error("database is locked"), ...nothing });
    expect(await forget()).toEqual({ ok: false, reason: status, message });
    expect(mocks.clearImages).toHaveBeenCalledOnce();
    expect(console.error).toHaveBeenCalledTimes(status === "failed" ? 1 : 0);
    await expectNothingHeld();
  });

  it.each([
    ["incomplete", "Not everything was deleted. Remove again to finish."],
    ["work-not-stopped", "The running work did not stop. Some records are already deleted. Remove again to finish."],
    ["failed", "An error stopped the deletion. Some records are already deleted. Remove again to finish."],
  ] as const)("says after %s that some records are gone, and deletes their face pictures", async (status, message) => {
    const deletedFaceIds = new Set(["face-1"]);
    mocks.forget.mockResolvedValue({ status, error: new Error("disk full"), itemCount: 50, deletedFaceIds });
    expect(await forget()).toEqual({ ok: false, reason: status, message, deletedCount: 50 });
    expect(mocks.deleteCrops).toHaveBeenCalledWith(deletedFaceIds);
    expect(mocks.clearImages).toHaveBeenCalledOnce();
    await expectNothingHeld();
  });

  it("answers an error before the deletion", async () => {
    deps.listRunningWork.mockImplementation(() => {
      throw new Error("listing failed");
    });
    expect(await forget()).toMatchObject({ ok: false, reason: "failed" });
    expectNothingDeleted();
    await expectNothingHeld();
  });

  it("only logs a problem with the face pictures", async () => {
    mocks.deleteCrops.mockRejectedValue(new Error("EPERM"));
    expect(await forget()).toEqual({ ok: true, itemCount: 3 });
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("clears the lists in memory only for folders that go", async () => {
    const folders = [FOLDER, "D:\\Photos\\2020", "D:\\Photos\\Kept", "D:\\Photos-2"];
    for (const map of [analyzedPhotosByFolder, detectedFacesByFolder]) {
      for (const folder of folders) map.set(folder, new Set([`${folder}\\a.jpg`]));
    }
    await forget(undefined, { folderPath: FOLDER, keptFolders: ["D:\\Photos\\Kept"] });
    for (const map of [analyzedPhotosByFolder, detectedFacesByFolder]) {
      expect([...map.keys()]).toEqual(["D:\\Photos\\Kept", "D:\\Photos-2"]);
    }
    expect(mocks.clearDescriptions).toHaveBeenCalledOnce();
    expect(mocks.clearSpeech).toHaveBeenCalledOnce();
  });
});
