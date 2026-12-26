import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginUserFileWrite,
  closeUserFileWrites,
  reopenUserFileWrites,
  waitForUserFileWrites,
} from "./user-file-writes";

const openTokens: Array<() => void> = [];

function begin(): () => void {
  const end = beginUserFileWrite();
  if (!end) throw new Error("The write was refused.");
  openTokens.push(end);
  return end;
}

/** Reads the result without waiting for it. */
function track(promise: Promise<boolean>): { result: boolean | "waiting" } {
  const state: { result: boolean | "waiting" } = { result: "waiting" };
  void promise.then((value) => {
    state.result = value;
  });
  return state;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const end of openTokens.splice(0)) end();
  reopenUserFileWrites();
  vi.useRealTimers();
});

describe("user file writes", () => {
  it("closes at once when nothing is written", async () => {
    await expect(closeUserFileWrites(1000)).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits for every running write", async () => {
    const endFirst = begin();
    const endSecond = begin();
    const closing = track(closeUserFileWrites(1000));

    endFirst();
    await vi.advanceTimersByTimeAsync(500);
    expect(closing.result).toBe("waiting");

    endSecond();
    await vi.advanceTimersByTimeAsync(0);
    expect(closing.result).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives false when a write does not end in time", async () => {
    begin();
    const closing = track(closeUserFileWrites(1000));

    await vi.advanceTimersByTimeAsync(999);
    expect(closing.result).toBe("waiting");
    await vi.advanceTimersByTimeAsync(1);
    expect(closing.result).toBe(false);
  });

  it("refuses writes while closed and allows them after reopening", async () => {
    await closeUserFileWrites(1000);
    expect(beginUserFileWrite()).toBeNull();

    reopenUserFileWrites();
    begin()();
    await expect(closeUserFileWrites(1000)).resolves.toBe(true);
  });

  it("counts a token once when it is called twice", async () => {
    const endFirst = begin();
    begin();
    endFirst();
    endFirst();
    const closing = track(closeUserFileWrites(1000));

    await vi.advanceTimersByTimeAsync(1000);
    expect(closing.result).toBe(false);
  });
});

describe("waiting for user file writes", () => {
  it("is done at once when nothing is written", async () => {
    await expect(waitForUserFileWrites(1000)).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not refuse new writes, and waits for them too", async () => {
    const endFirst = begin();
    const waiting = track(waitForUserFileWrites(1000));
    const endSecond = begin();

    endFirst();
    await vi.advanceTimersByTimeAsync(500);
    expect(waiting.result).toBe("waiting");

    endSecond();
    await vi.advanceTimersByTimeAsync(0);
    expect(waiting.result).toBe(true);
    begin();
  });

  it("gives false when a write does not end in time", async () => {
    begin();
    const waiting = track(waitForUserFileWrites(1000));
    await vi.advanceTimersByTimeAsync(1000);
    expect(waiting.result).toBe(false);
  });
});
