import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * Downloads one URL with byte progress. Uses fetch so redirects from Hugging Face
 * are followed, and writes a partial file until the download finishes.
 */
export async function downloadToFile(options: {
  url: string;
  destination: string;
  signal?: AbortSignal;
  onProgress?: (received: number, total: number | null) => void;
}): Promise<void> {
  await fs.mkdir(path.dirname(options.destination), { recursive: true });
  const partial = `${options.destination}.partial`;
  const response = await fetch(options.url, {
    signal: options.signal,
    redirect: "follow",
    headers: { "User-Agent": "ai-media-library" },
  });
  if (!response.ok || !response.body) {
    throw new Error(`Download failed (${response.status}) for ${options.url}`);
  }
  const totalHeader = response.headers.get("content-length");
  const total = totalHeader != null ? Number(totalHeader) : null;
  const readable = Readable.fromWeb(response.body as import("node:stream/web").ReadableStream<Uint8Array>);
  let received = 0;
  readable.on("data", (chunk: Buffer) => {
    received += chunk.length;
    options.onProgress?.(received, Number.isFinite(total) ? total : null);
  });
  const abortDownload = (): void => {
    readable.destroy(new Error("Text model download cancelled"));
  };
  if (options.signal?.aborted) abortDownload();
  else options.signal?.addEventListener("abort", abortDownload, { once: true });
  try {
    await pipeline(readable, createWriteStream(partial));
    await fs.rename(partial, options.destination);
  } catch (error) {
    await fs.rm(partial, { force: true });
    throw error;
  } finally {
    options.signal?.removeEventListener("abort", abortDownload);
  }
}
