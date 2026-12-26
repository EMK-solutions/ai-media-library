import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DuplicateMarkedFilesDeleteJobResult } from "../../../src/shared/ipc";
import type { PipelineContext } from "../pipeline-context";

const mocks = vi.hoisted(() => ({ deleteFiles: vi.fn() }));

vi.mock("../../lib/run-duplicate-marked-files-delete", () => ({
  runDuplicateMarkedFilesDelete: mocks.deleteFiles,
}));

import { closeUserFileWrites, reopenUserFileWrites } from "../../lib/user-file-writes";
import { duplicateMarkedFilesDeleteDefinition } from "./duplicate-marked-files-delete";

const RESULT: DuplicateMarkedFilesDeleteJobResult = { deletedMediaItemIds: ["item"], failed: [] };

function deleteDuplicates(): Promise<DuplicateMarkedFilesDeleteJobResult> {
  const context = { report: vi.fn() } as unknown as PipelineContext;
  return duplicateMarkedFilesDeleteDefinition.run(context, {
    targets: [{ mediaItemId: "item", sourcePath: "/photos/a.jpg" }],
    useTrash: true,
  });
}

/** True when no write holds a token right now. */
async function areAllWritesEnded(): Promise<boolean> {
  const ended = await closeUserFileWrites(0);
  reopenUserFileWrites();
  return ended;
}

beforeEach(() => {
  mocks.deleteFiles.mockReset();
});

afterEach(() => {
  reopenUserFileWrites();
});

describe("duplicate deletion and file writes", () => {
  it("deletes nothing while file writes are closed", async () => {
    await closeUserFileWrites(0);

    await expect(deleteDuplicates()).rejects.toThrow("The app is restarting.");
    expect(mocks.deleteFiles).not.toHaveBeenCalled();
  });

  it("holds the token until the deletion is done", async () => {
    let endDeletion = (_result: DuplicateMarkedFilesDeleteJobResult): void => undefined;
    mocks.deleteFiles.mockReturnValue(
      new Promise<DuplicateMarkedFilesDeleteJobResult>((resolve) => {
        endDeletion = resolve;
      }),
    );

    const result = deleteDuplicates();
    expect(await areAllWritesEnded()).toBe(false);

    endDeletion(RESULT);
    expect(await result).toEqual(RESULT);
    expect(await areAllWritesEnded()).toBe(true);
  });

  it("releases the token when the deletion fails", async () => {
    mocks.deleteFiles.mockRejectedValue(new Error("disk is gone"));

    await expect(deleteDuplicates()).rejects.toThrow("disk is gone");
    expect(await areAllWritesEnded()).toBe(true);
  });
});
