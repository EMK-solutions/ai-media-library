import { describe, expect, it } from "vitest";
import { enqueueEmbedJob } from "./embed-queue";

function deferred(): { promise: Promise<number[]>; resolve: (vector: number[]) => void } {
  let resolve: (vector: number[]) => void = () => undefined;
  const promise = new Promise<number[]>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe("enqueueEmbedJob", () => {
  it("returns the vector when the model call finishes", async () => {
    const job = enqueueEmbedJob(Promise.resolve(), "hello", undefined, async () => [1, 2]);
    await expect(job.caller).resolves.toEqual([1, 2]);
    await expect(job.chain).resolves.toBeUndefined();
  });

  it("rejects the caller on cancel and still waits for the model call", async () => {
    const pending = deferred();
    const calls: string[] = [];
    const controller = new AbortController();
    const first = enqueueEmbedJob(Promise.resolve(), "first", controller.signal, (text) => {
      calls.push(text);
      return pending.promise;
    });
    await Promise.resolve();
    controller.abort();
    await expect(first.caller).rejects.toThrow("Text embedding cancelled");

    let secondStarted = false;
    const second = enqueueEmbedJob(first.chain, "second", undefined, async (text) => {
      secondStarted = true;
      calls.push(text);
      return [3];
    });
    await Promise.resolve();
    expect(secondStarted).toBe(false);
    pending.resolve([9]);
    await expect(second.caller).resolves.toEqual([3]);
    expect(calls).toEqual(["first", "second"]);
  });

  it("rejects immediately when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    let started = false;
    const job = enqueueEmbedJob(Promise.resolve(), "skip", controller.signal, async () => {
      started = true;
      return [1];
    });
    await expect(job.caller).rejects.toThrow("Text embedding cancelled");
    expect(started).toBe(false);
    await expect(job.chain).resolves.toBeUndefined();
  });
});
