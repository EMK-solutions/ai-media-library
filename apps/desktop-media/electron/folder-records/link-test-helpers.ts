/** Shared by the tests with links: real folders that are reached through a second path. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** A junction on Windows, which needs no rights, and a symbolic link elsewhere. */
export function linkFolder(target: string, link: string): void {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(target, link, "junction");
}

/** The same folder through the administrative share of this computer: `C:\a` gives `\\host\C$\a`. */
export function toNetworkPath(host: string, folder: string): string {
  return `\\\\${host}\\${folder[0]}$${folder.slice(2)}`;
}

/** Two names of this computer. Each gives a real path of its own for the same folder. */
export const NETWORK_HOSTS = ["localhost", "127.0.0.1"] as const;

/** False on other systems, without administrator rights and where the share is off. */
export function hasNetworkPaths(): boolean {
  if (process.platform !== "win32") return false;
  try {
    NETWORK_HOSTS.forEach((host) => fs.readdirSync(toNetworkPath(host, os.tmpdir())));
    return true;
  } catch {
    return false;
  }
}

/** Removes the links themselves first, so that nothing is ever deleted through one. */
export function removeFolderWithLinks(root: string): void {
  const removeLinks = (folder: string): void => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const entryPath = path.join(folder, entry.name);
      if (entry.isSymbolicLink()) fs.unlinkSync(entryPath);
      else if (entry.isDirectory()) removeLinks(entryPath);
    }
  };
  removeLinks(root);
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
