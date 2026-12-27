import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { E2E_PHOTOS_DIR } from "../e2e/fixtures/e2e-photos-library";

/** Fixed, so the paths on the screens are the same in every run. */
const PARENT = path.join(os.tmpdir(), "emk-visual", "panel");
const FILE_DATE = new Date("2026-05-17T10:00:00Z");

export interface PanelFolders {
  roots: [string, string];
  /** From the first library folder down to the one with the photos. */
  deepPath: string[];
}

/** Two library folders with short names. One has a deep tree with photos at its end. */
export function createPanelFolders(): PanelFolders {
  fs.rmSync(PARENT, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  const family = path.join(PARENT, "Family photos");
  const scans = path.join(PARENT, "Old scans");
  const deepPath = [family];
  for (const name of ["Travel", "Europe", "2023", "Summer", "Lake district", "Day 1"]) {
    deepPath.push(path.join(deepPath.at(-1)!, name));
  }
  const photoFolder = deepPath.at(-1)!;
  fs.mkdirSync(photoFolder, { recursive: true });
  for (const folder of ["Birthdays", "Garden", path.join("Travel", "Asia"), path.join("Travel", "Europe", "2024")]) {
    fs.mkdirSync(path.join(family, folder), { recursive: true });
  }
  fs.mkdirSync(path.join(scans, "Letters"), { recursive: true });
  for (const photo of fs.readdirSync(E2E_PHOTOS_DIR).filter((name) => /\.jpe?g$/i.test(name))) {
    fs.copyFileSync(path.join(E2E_PHOTOS_DIR, photo), path.join(photoFolder, photo));
    fs.utimesSync(path.join(photoFolder, photo), FILE_DATE, FILE_DATE);
  }
  return { roots: [family, scans], deepPath };
}
