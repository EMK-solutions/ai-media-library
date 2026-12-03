import os from "node:os";
import { describe, expect, it } from "vitest";
import { spawnLiveConsole } from "./spawn-live-console";

const script =
  "process.stderr.write('tty='+(process.stderr.isTTY?1:0)+'\\n');" +
  "process.stderr.write('progress = 25%\\n');" +
  "setTimeout(function(){process.stderr.write('progress = 50%\\n')},250)";

describe.skipIf(process.platform !== "win32")("spawnLiveConsole", () => {
  it("flushes console progress before the child exits", async () => {
    const child = await spawnLiveConsole({
      file: process.execPath,
      args: ["-e", script],
      cwd: os.tmpdir(),
    });
    const started = Date.now();
    const times: number[] = [];
    let output = "";
    let errors = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      const found = output.match(/progress = \d+%/g) ?? [];
      while (times.length < found.length) times.push(Date.now() - started);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      errors += chunk.toString();
    });
    const code = await new Promise<number | null>((resolve, reject) => {
      child.on("error", reject);
      child.on("close", resolve);
    });
    expect(code, `${errors}\n${output}`).toBe(0);
    expect(output).toContain("tty=1");
    expect(times.length).toBeGreaterThanOrEqual(2);
    expect(times[0]).toBeLessThan((times[times.length - 1] ?? 0) - 80);
  }, 30_000);
});
