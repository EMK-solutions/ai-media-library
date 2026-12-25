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
  await fs.rm(tempDir, { recursive: true, force: true });
});

function errorWithCode(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(code), { code });
}

describe("writeFileAtomic", () => {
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
