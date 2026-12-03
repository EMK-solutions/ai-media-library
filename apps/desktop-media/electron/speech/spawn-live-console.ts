import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Windows fully buffers a redirected stderr, and whisper-cli never flushes its
 * progress lines. A pseudoconsole is a character device, so those lines arrive
 * while the file is still transcribing.
 */
export async function spawnLiveConsole(options: {
  file: string;
  args: string[];
  cwd: string;
  signal?: AbortSignal;
}): Promise<ChildProcess> {
  const host = await ensureConptyHost();
  return spawn(host, [options.cwd, options.file, ...options.args], {
    windowsHide: true,
    signal: options.signal,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function ensureConptyHost(): Promise<string> {
  const sourcePath = path.join(path.dirname(fileURLToPath(import.meta.url)), "conpty-host.cs");
  const source = await fs.promises.readFile(sourcePath, "utf8");
  const hash = crypto.createHash("sha256").update(source).digest("hex").slice(0, 12);
  const exePath = path.join(os.tmpdir(), `emk-conpty-host-${hash}.exe`);
  if (fs.existsSync(exePath)) return exePath;
  const csc = cscPath();
  if (!csc) {
    throw new Error("Windows csc.exe was not found, so speech progress cannot update while a video is transcribing.");
  }
  const csPath = path.join(os.tmpdir(), `emk-conpty-host-${hash}.cs`);
  await fs.promises.writeFile(csPath, source);
  await execFile(csc, ["/nologo", "/optimize+", "/target:exe", `/out:${exePath}`, csPath]);
  return exePath;
}

function cscPath(): string | null {
  const windir = process.env.WINDIR ?? "C:\\Windows";
  const candidates = [
    path.join(windir, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"),
    path.join(windir, "Microsoft.NET", "Framework", "v4.0.30319", "csc.exe"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function execFile(file: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { windowsHide: true });
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `csc.exe exit ${code}`));
    });
  });
}
