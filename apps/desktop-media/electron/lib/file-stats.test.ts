import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileStats } from "./file-stats";

describe("readFileStats", () => {
  let dir = "";
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-file-stats-"));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("gives the same size and times as an ordinary stat", async () => {
    // The times are stored and compared, so a difference would make all files look changed.
    const times = [1_798_248_756.1130754, 1_711_956_244.0900086, 1_600_000_000.9999999, 1, 0.5];
    for (const [index, seconds] of times.entries()) {
      const file = path.join(dir, `${index}.jpg`);
      fs.writeFileSync(file, "x".repeat(index + 1));
      fs.utimesSync(file, seconds, seconds);
      const plain = fs.statSync(file);
      const stats = await readFileStats(file);
      expect(stats).toMatchObject({ isFile: true, size: index + 1, mtimeMs: plain.mtimeMs, ctimeMs: plain.ctimeMs });
    }
    expect((await readFileStats(dir)).isFile).toBe(false);
  });

  it("gives the exact ID, and none when the drive has no IDs", async () => {
    const real = fs.statSync(dir, { bigint: true });
    const stat = vi.spyOn(fsPromises, "stat");
    stat.mockResolvedValue(Object.assign(real, { ino: BigInt("-2") }) as never);
    expect((await readFileStats(dir)).osFileId).toBe("18446744073709551614");
    for (const noId of [0, -1]) {
      stat.mockResolvedValue(Object.assign(real, { ino: BigInt(noId) }) as never);
      expect((await readFileStats(dir)).osFileId).toBeNull();
    }
  });

  it("rejects for a missing file", async () => {
    await expect(readFileStats(path.join(dir, "missing.jpg"))).rejects.toThrow("ENOENT");
  });
});
