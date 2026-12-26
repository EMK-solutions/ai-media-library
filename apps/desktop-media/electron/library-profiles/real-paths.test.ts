import fsPromises from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findRealPath } from "./real-paths";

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
});

afterEach(async () => {
  // The module keeps unfinished calls, so none may stay for the next test.
  while (open.size > 0) {
    [...open.keys()].forEach((folder) => finish(folder));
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
function watch(lookup: Promise<string | null>): () => string | null {
  let answer: string | null = "waiting";
  void lookup.then((realPath) => {
    answer = realPath;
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
