import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { downloadToFile } from "./download-to-file";

async function listen(server: http.Server): Promise<number> {
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (address == null || typeof address === "string") throw new Error("No port");
  return address.port;
}

describe("downloadToFile", () => {
  it("writes the body and reports byte progress", async () => {
    const server = http.createServer((_req, res) => {
      res.setHeader("content-length", "5");
      res.end("hello");
    });
    const port = await listen(server);
    const destination = path.join(os.tmpdir(), `emk-download-${Date.now()}.bin`);
    const ticks: Array<{ received: number; total: number | null }> = [];
    try {
      await downloadToFile({
        url: `http://127.0.0.1:${port}/model.bin`,
        destination,
        onProgress: (received, total) => ticks.push({ received, total }),
      });
      expect(await fs.readFile(destination, "utf8")).toBe("hello");
      expect(ticks.at(-1)).toEqual({ received: 5, total: 5 });
      expect(ticks.some((tick) => tick.received > 0)).toBe(true);
    } finally {
      server.close();
      await fs.rm(destination, { force: true });
    }
  });

  it("rejects a cancelled download and leaves no finished file", async () => {
    const server = http.createServer((_req, res) => {
      res.setHeader("content-length", "100");
      res.write("partial");
    });
    const port = await listen(server);
    const destination = path.join(os.tmpdir(), `emk-download-cancel-${Date.now()}.bin`);
    const controller = new AbortController();
    const pending = downloadToFile({
      url: `http://127.0.0.1:${port}/slow.bin`,
      destination,
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toThrow();
    await expect(fs.stat(destination)).rejects.toThrow();
    server.close();
  });
});
