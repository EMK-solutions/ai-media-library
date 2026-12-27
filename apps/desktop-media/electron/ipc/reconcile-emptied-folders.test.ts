import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ observe: vi.fn(), reconcile: vi.fn() }));
vi.mock("../db/file-identity", () => ({ observeFiles: mocks.observe }));
vi.mock("../db/media-item-reconciliation", () => ({ reconcileFolder: mocks.reconcile }));

import { reconcileEmptiedFolders } from "./reconcile-emptied-folders";

let root = "";
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-emptied-"));
  mocks.observe.mockReset().mockResolvedValue(undefined);
  mocks.reconcile.mockReset().mockReturnValue({ softDeletedItems: [{ id: "1", sourcePath: "x" }] });
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("reconcileEmptiedFolders", () => {
  it("marks photos as removed only in folders that can be read and have no media files", async () => {
    const emptied = path.join(root, "emptied");
    const used = path.join(root, "used");
    for (const folder of [emptied, used]) fs.mkdirSync(folder);
    fs.writeFileSync(path.join(emptied, "notes.txt"), "");
    fs.writeFileSync(path.join(used, "video.mp4"), "");

    const removed = await reconcileEmptiedFolders([emptied, used, path.join(root, "unplugged")], "library");

    expect(removed).toEqual([{ id: "1", sourcePath: "x" }]);
    expect(mocks.reconcile.mock.calls).toEqual([[emptied, new Set(), "library"]]);
  });
});
