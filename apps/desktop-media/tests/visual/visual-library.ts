import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { E2E_PHOTOS_DIR } from "../e2e/fixtures/e2e-photos-library";

export interface VisualLibrary {
  root: string;
  done: string;
  inProgress: string;
  failed: string;
  notStarted: string;
  photoWaiting: string;
  longName: string;
}

type SubfolderKey = Exclude<keyof VisualLibrary, "root">;

/** Fixed, so the paths on the screens are the same in every run. */
const LIBRARY_ROOT = path.join(os.tmpdir(), "emk-visual", "Family archive");
const LONG_NAME =
  "2019 Long summer weekend with grandparents and cousins in the old farmhouse near the coast, photos from phones";
const FILE_DATE = new Date("2026-05-17T10:00:00Z");
/** The only photo that is the same file in two subfolders, for the duplicates screen. */
const DUPLICATE_PHOTO = "20230810_141737.jpg";

const SUBFOLDERS: Record<SubfolderKey, { name: string; photos: readonly string[] }> = {
  done: {
    name: "2023 Winter",
    photos: ["20191013_142053.jpg", "20200821_101037.jpg", DUPLICATE_PHOTO, "face-detect-sample-01.jpg"],
  },
  inProgress: {
    name: "2024 Lake district",
    photos: ["20200910_151932.jpg", "20210721_172049.jpg", "20210724_074059.jpg", "IMG-20220802-WA0016.jpg"],
  },
  photoWaiting: {
    name: "2025 Alps and coast",
    photos: ["20191013_142053.jpg", "20200821_101037.jpg", "20210721_172049.jpg", DUPLICATE_PHOTO],
  },
  failed: {
    name: "2026 Scanned prints",
    photos: ["receipt-mock-01-german.jpg", "receipt-mock-02-french.jpg", "rotated-bw-01.jpg", "rotated-bw-02.jpg"],
  },
  notStarted: {
    name: "Camera imports",
    photos: ["20200910_151932.jpg", "20210724_074059.jpg", "IMG-20220802-WA0016.jpg", "face-detect-sample-01.jpg"],
  },
  longName: {
    name: LONG_NAME,
    photos: ["20191013_142053.jpg", "20200910_151932.jpg", "20210721_172049.jpg", "20210724_074059.jpg"],
  },
};

function copyPhoto(photo: string, folderPath: string, folderName: string): void {
  const target = path.join(folderPath, photo);
  fs.copyFileSync(path.join(E2E_PHOTOS_DIR, photo), target);
  // The same few photos fill all folders. Bytes after the image data keep the picture and change the
  // hash, so only DUPLICATE_PHOTO counts as a duplicate.
  if (photo !== DUPLICATE_PHOTO) fs.appendFileSync(target, folderName);
  fs.utimesSync(target, FILE_DATE, FILE_DATE);
}

/** Deletes and creates the library folder. Only copies are written, `test-assets` stays unchanged. */
export function createVisualLibrary(): VisualLibrary {
  fs.rmSync(LIBRARY_ROOT, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  const createSubfolder = (key: SubfolderKey): string => {
    const { name, photos } = SUBFOLDERS[key];
    const folderPath = path.join(LIBRARY_ROOT, name);
    fs.mkdirSync(folderPath, { recursive: true });
    for (const photo of photos) copyPhoto(photo, folderPath, name);
    return folderPath;
  };
  return {
    root: LIBRARY_ROOT,
    done: createSubfolder("done"),
    inProgress: createSubfolder("inProgress"),
    failed: createSubfolder("failed"),
    notStarted: createSubfolder("notStarted"),
    photoWaiting: createSubfolder("photoWaiting"),
    longName: createSubfolder("longName"),
  };
}
