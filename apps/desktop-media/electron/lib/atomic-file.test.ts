import type { Stats } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeFileAtomic } from "./atomic-file";

let tempDir: string;
let target: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "emk-atomic-file-test-"));
  target = path.join(tempDir, "data.json");
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(tempDir, { recursive: true, force: true });
});

function errorWithCode(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(code), { code });
}

/** Creating a file link needs extra rights on Windows, so tests pretend that every file is one. */
function simulateLinks(): void {
  vi.spyOn(fs, "lstat").mockResolvedValue({ isSymbolicLink: () => true } as Stats);
}

describe("writeFileAtomic", () => {
  it("writes to the target of a link and next to it", async () => {
    const linkTarget = path.join(tempDir, "real", "data.json");
    await fs.mkdir(path.dirname(linkTarget));
    await fs.writeFile(linkTarget, "old");
    await fs.writeFile(target, "link");
    simulateLinks();
    vi.spyOn(fs, "realpath").mockResolvedValue(linkTarget);
    const rename = vi.fn<typeof fs.rename>(fs.rename);
    await writeFileAtomic(target, "new", rename);
    expect(await fs.readFile(linkTarget, "utf-8")).toBe("new");
    expect(await fs.readFile(target, "utf-8")).toBe("link");
    expect(path.dirname(String(rename.mock.calls[0]?.[0]))).toBe(path.dirname(linkTarget));
  });

  it("writes nothing when the link target cannot be determined", async () => {
    await fs.writeFile(target, "old");
    simulateLinks();
    vi.spyOn(fs, "realpath").mockRejectedValue(errorWithCode("EACCES"));
    await expect(writeFileAtomic(target, "new")).rejects.toMatchObject({ code: "EACCES" });
    expect(await fs.readFile(target, "utf-8")).toBe("old");
    expect(await fs.readdir(tempDir)).toEqual(["data.json"]);
  });

  it("does not need realpath for a normal file", async () => {
    await fs.writeFile(target, "old");
    const realpath = vi.spyOn(fs, "realpath").mockRejectedValue(errorWithCode("EACCES"));
    await writeFileAtomic(target, "new");
    expect(realpath).not.toHaveBeenCalled();
    expect(await fs.readFile(target, "utf-8")).toBe("new");
  });

  it.runIf(process.platform === "linux")("keeps a real link and replaces a broken one", async () => {
    const linkTarget = path.join(tempDir, "real.json");
    await fs.writeFile(linkTarget, "old");
    await fs.symlink(linkTarget, target);
    await writeFileAtomic(target, "new");
    expect((await fs.lstat(target)).isSymbolicLink()).toBe(true);
    expect(await fs.readFile(linkTarget, "utf-8")).toBe("new");

    await fs.rm(linkTarget);
    await writeFileAtomic(target, "newer");
    expect((await fs.lstat(target)).isSymbolicLink()).toBe(false);
    expect(await fs.readFile(target, "utf-8")).toBe("newer");
  });

  it("creates missing folders", async () => {
    const nested = path.join(tempDir, "a", "b", "data.json");
    await writeFileAtomic(nested, "new");
    expect(await fs.readFile(nested, "utf-8")).toBe("new");
  });

  it("replaces existing content and leaves no temp file", async () => {
    await fs.writeFile(target, "a much longer old content");
    await writeFileAtomic(target, "n\u00e9w");
    expect(await fs.readFile(target, "utf-8")).toBe("n\u00e9w");
    expect(await fs.readdir(tempDir)).toEqual(["data.json"]);
  });

  it("retries a rename that is blocked for a short time", async () => {
    const rename = vi
      .fn<typeof fs.rename>(fs.rename)
      .mockRejectedValueOnce(errorWithCode("EBUSY"))
      .mockRejectedValueOnce(errorWithCode("EBUSY"));
    await writeFileAtomic(target, "new", rename);
    expect(rename).toHaveBeenCalledTimes(3);
    expect(await fs.readFile(target, "utf-8")).toBe("new");
    expect(await fs.readdir(tempDir)).toEqual(["data.json"]);
  });

  it.each([
    ["EPERM", 5],
    ["ENOSPC", 1],
  ])("keeps the old content when the rename fails with %s (%i attempts)", async (code, attempts) => {
    await fs.writeFile(target, "old");
    const rename = vi.fn<typeof fs.rename>().mockRejectedValue(errorWithCode(code));
    await expect(writeFileAtomic(target, "new", rename)).rejects.toMatchObject({ code });
    expect(rename).toHaveBeenCalledTimes(attempts);
    expect(await fs.readFile(target, "utf-8")).toBe("old");
    expect(await fs.readdir(tempDir)).toEqual(["data.json"]);
  });
});
