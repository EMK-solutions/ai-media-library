import { EventEmitter } from "node:events";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ spawn: vi.fn(), resolveFfmpegPath: vi.fn() }));

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: mocks.spawn,
}));
vi.mock("../tv-broadcast-video-proxy", () => ({ resolveFfmpegPath: mocks.resolveFfmpegPath }));

import { extractVideoFaceFrames, removeExtractedVideoFrames } from "./extract-frames";

class FakeFfmpeg extends EventEmitter {
  stderr = new EventEmitter();
  kill = vi.fn(() => {
    this.emit("close", null);
    return true;
  });
}

const extract = (signal?: AbortSignal): ReturnType<typeof extractVideoFaceFrames> =>
  extractVideoFaceFrames({ sourcePath: "clip.mp4", intervalSec: 1, durationSec: 10, signal });

/** ffmpeg writes its first image into the folder of the last argument, then `finish` ends it. */
function startsFfmpeg(finish: (child: FakeFfmpeg) => void): void {
  mocks.spawn.mockImplementation((_command: string, args: string[]) => {
    const child = new FakeFfmpeg();
    void fs.writeFile(args.at(-1)!.replace("%06d", "000001"), "jpg").then(() => finish(child));
    return child;
  });
}

describe("extractVideoFaceFrames", () => {
  let tempRoot = "";

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "emk-extract-test-"));
    // Its own temp folder, so the test sees nothing of the machine.
    vi.spyOn(os, "tmpdir").mockReturnValue(tempRoot);
    mocks.resolveFfmpegPath.mockReturnValue("ffmpeg");
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it("returns the images and leaves the folder to the caller", async () => {
    startsFfmpeg((child) => child.emit("close", 0));
    const result = await extract();
    expect(result.frames).toHaveLength(1);
    expect(await fs.readdir(tempRoot)).toHaveLength(1);
    await removeExtractedVideoFrames(result.tempDir);
    expect(await fs.readdir(tempRoot)).toEqual([]);
  });

  it("removes the folder when ffmpeg is cancelled", async () => {
    const controller = new AbortController();
    startsFfmpeg(() => controller.abort());
    await expect(extract(controller.signal)).rejects.toThrow();
    expect(await fs.readdir(tempRoot)).toEqual([]);
  });

  it("removes the folder when ffmpeg cannot start", async () => {
    startsFfmpeg((child) => child.emit("error", new Error("spawn EACCES")));
    await expect(extract()).rejects.toThrow("spawn EACCES");
    expect(await fs.readdir(tempRoot)).toEqual([]);
  });

  it("removes the folder when there is no ffmpeg", async () => {
    mocks.resolveFfmpegPath.mockReturnValue(null);
    await expect(extract()).rejects.toThrow("ffmpeg is not available");
    expect(await fs.readdir(tempRoot)).toEqual([]);
  });
});
