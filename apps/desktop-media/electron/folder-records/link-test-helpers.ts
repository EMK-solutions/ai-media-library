/** Shared by the tests with links: real folders that are reached through a second path. */
import fs from "node:fs";
import path from "node:path";

/** A junction on Windows, which needs no rights, and a symbolic link elsewhere. */
export function linkFolder(target: string, link: string): void {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(target, link, "junction");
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
