import fsPromises from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findFolderIds, findRealPath } from "./real-paths";

/** Unfinished calls, in the order they started. */
let open: Map<string, (realPath: string | Error) => void>;
let started: string[];

beforeEach(() => {
  open = new Map();
  started = [];
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const realpath = (folder: string): Promise<string> =>
    new Promise((resolve, reject) => {
      started.push(folder);
      open.set(folder, (answer) => {
        open.delete(folder);
        if (answer instanceof Error) reject(answer);
        else resolve(answer);
      });
    });
  vi.spyOn(fsPromises, "realpath").mockImplementation(realpath as typeof fsPromises.realpath);
  // A stat call is open under `id <path>` and ends with the numbers as a text: `<dev> <ino>`.
  const stat = async (path: string, options: { bigint: true }): Promise<{ dev: bigint; ino: bigint }> => {
    expect(options).toEqual({ bigint: true });
    const [dev, ino] = (await realpath(`id ${path}`)).split(" ");
    return { dev: BigInt(dev!), ino: BigInt(ino!) };
  };
  vi.spyOn(fsPromises, "stat").mockImplementation(stat as unknown as typeof fsPromises.stat);
});

afterEach(async () => {
  // The module keeps unfinished calls, so none may stay for the next test.
  while (open.size > 0) {
    [...open.keys()].forEach((folder) => finish(folder, new Error("The test is over.")));
    await flush();
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function finish(folder: string, answer: string | Error = `${folder}-real`): void {
  open.get(folder)?.(answer);
}

async function flush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

/** "waiting" until the lookup has an answer. */
function watch<T>(lookup: Promise<T>): () => T | "waiting" {
  let answer: T | "waiting" = "waiting";
  void lookup.then((value) => {
    answer = value;
  });
  return () => answer;
}

describe("findRealPath", () => {
  it("gives the real path, or null when there is none", async () => {
    const found = watch(findRealPath("/a", true));
    const missing = watch(findRealPath("/b", false));
    finish("/a");
    finish("/b", new Error("ENOENT"));
    await flush();

    expect([found(), missing()]).toEqual(["/a-real", null]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("has at most two open calls and uses a slot that becomes free", async () => {
    const answers = ["/a", "/b", "/c", "/d"].map((folder) => watch(findRealPath(folder, false)));
    expect(started).toEqual(["/a", "/b"]);

    finish("/b");
    await flush();
    expect(started).toEqual(["/a", "/b", "/c"]);
    finish("/c");
    await flush();
    finish("/d");
    await flush();

    expect(answers.map((answer) => answer())).toEqual(["waiting", "/b-real", "/c-real", "/d-real"]);
  });

  it("starts a folder that is being added before the queued folders of another check", async () => {
    ["/a", "/b", "/c"].forEach((folder) => void findRealPath(folder, false));
    void findRealPath("/new", true);

    finish("/a");
    await flush();

    expect(started).toEqual(["/a", "/b", "/new"]);
  });

  it("shares an unfinished call and does not keep a finished one", async () => {
    const answers = [watch(findRealPath("/a", false)), watch(findRealPath("/a", true))];
    expect(started).toEqual(["/a"]);
    finish("/a");
    await flush();
    expect(answers.map((answer) => answer())).toEqual(["/a-real", "/a-real"]);

    const again = watch(findRealPath("/a", false));
    finish("/a", "/moved");
    await flush();
    expect(started).toEqual(["/a", "/a"]);
    expect(again()).toBe("/moved");
  });

  it("counts the 2 seconds from the start of the call", async () => {
    const first = watch(findRealPath("/a", false));
    await vi.advanceTimersByTimeAsync(1500);
    const second = watch(findRealPath("/a", false));
    await vi.advanceTimersByTimeAsync(499);
    expect([first(), second()]).toEqual(["waiting", "waiting"]);

    await vi.advanceTimersByTimeAsync(1);
    expect([first(), second()]).toEqual([null, null]);
    // The time stands still, so this can only end without waiting.
    expect(await findRealPath("/a", false)).toBeNull();
    expect(started).toEqual(["/a"]);
  });

  it("does not wait for a slot while both calls ran out of time, and forgets the queued folder", async () => {
    const answers = ["/a", "/b", "/c"].map((folder) => watch(findRealPath(folder, false)));
    await vi.advanceTimersByTimeAsync(2000);
    expect(answers.map((answer) => answer())).toEqual([null, null, null]);
    expect(await findRealPath("/d", true)).toBeNull();

    finish("/a");
    await flush();
    expect(started).toEqual(["/a", "/b"]);
    void findRealPath("/d", true);
    expect(started).toEqual(["/a", "/b", "/d"]);
  });

  it("waits at most 2 seconds in all, also when the call started late", async () => {
    const answers = ["/a", "/b", "/c"].map((folder) => watch(findRealPath(folder, false)));
    await vi.advanceTimersByTimeAsync(1900);
    finish("/a");
    await flush();
    expect(started).toContain("/c");

    await vi.advanceTimersByTimeAsync(100);
    expect(answers.map((answer) => answer())).toEqual(["/a-real", null, null]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("findFolderIds", () => {
  it("tells large numbers apart, and knows nothing of a failed call or an empty identity", async () => {
    const ids = watch(findFolderIds("/a", ["/a", "/b", "/c", "/d"], true));
    // As ordinary numbers these two are equal.
    finish("id /a", "7 50384020831248494");
    finish("id /b", "7 50384020831248495");
    await flush();
    finish("id /c", new Error("EACCES"));
    finish("id /d", "7 0");
    await flush();
    expect(ids()).toEqual(["7:50384020831248494", "7:50384020831248495", null, null]);
  });

  it("shares the two slots with the real paths, and asks once for a folder above several", async () => {
    void findRealPath("/a", true);
    void findFolderIds("/x/1", ["/x/1", "/x"], true);
    void findFolderIds("/x/2", ["/x/2", "/x"], true);
    expect(started).toEqual(["/a", "id /x/1"]);
    for (const next of ["id /x/1", "id /x", "id /x/2"]) {
      finish(next, "1 1");
      await flush();
    }
    expect(started).toEqual(["/a", "id /x/1", "id /x", "id /x/2"]);
  });

  it("asks nothing of a drive that hangs, so that the other folders keep a slot", async () => {
    const hanging = watch(findRealPath("/off", true));
    await vi.advanceTimersByTimeAsync(2000);
    expect(hanging()).toBeNull();
    // The time stands still, so this can only end without waiting.
    expect(await findFolderIds("/off", ["/off", "/"], true)).toEqual([null, null]);
    expect(started).toEqual(["/off"]);

    const other = watch(findFolderIds("/on", ["/on"], true));
    finish("id /on", "1 2");
    await flush();
    expect(other()).toEqual(["1:2"]);
  });

  it("gives what it has after 2 seconds", async () => {
    const ids = watch(findFolderIds("/a", ["/a", "/"], true));
    finish("id /a", "1 2");
    await vi.advanceTimersByTimeAsync(1999);
    expect(ids()).toBe("waiting");
    await vi.advanceTimersByTimeAsync(1);
    expect(ids()).toEqual(["1:2", null]);
  });
});
