import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ElectronApplication, Page } from "@playwright/test";
import { Jimp } from "jimp";
import {
  IPC_CHANNELS,
  type DesktopFaceInstance,
  type DesktopFacePersonTagSuggestion,
  type DesktopMediaItemMetadata,
} from "../../src/shared/ipc";
import { E2E_MEDIA_MIXED_DIR } from "../e2e/fixtures/e2e-media-mixed-library";
import { E2E_PHOTOS_DIR } from "../e2e/fixtures/e2e-photos-library";
import { FACE_PHOTO } from "./mock-library-content";
import { PEOPLE } from "./visual-library-steps";

/** Fixed, so the paths on the screens are the same in every run. */
const VIEWER_ROOT = path.join(os.tmpdir(), "emk-visual", "Viewer samples");
const FILE_DATE = new Date("2026-05-17T10:00:00Z");

/** Creates a folder with a white photo, a black photo, a portrait and a video. */
export async function createViewerLibrary(): Promise<string> {
  fs.rmSync(VIEWER_ROOT, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  fs.mkdirSync(VIEWER_ROOT, { recursive: true });
  const size = { width: 2400, height: 1600 };
  await new Jimp({ ...size, color: 0xffffffff }).write(path.join(VIEWER_ROOT, "white.jpg") as `${string}.jpg`);
  await new Jimp({ ...size, color: 0x000000ff }).write(path.join(VIEWER_ROOT, "black.jpg") as `${string}.jpg`);
  fs.copyFileSync(path.join(E2E_PHOTOS_DIR, FACE_PHOTO), path.join(VIEWER_ROOT, FACE_PHOTO));
  fs.copyFileSync(path.join(E2E_MEDIA_MIXED_DIR, "media-2.mp4"), path.join(VIEWER_ROOT, "clip.mp4"));
  for (const name of fs.readdirSync(VIEWER_ROOT)) fs.utimesSync(path.join(VIEWER_ROOT, name), FILE_DATE, FILE_DATE);
  return VIEWER_ROOT;
}

function faceInstance(index: number, person: (typeof PEOPLE)[number] | null, x: number): DesktopFaceInstance {
  return {
    id: `visual-viewer-face-${index}`,
    media_item_id: "visual-viewer-photo",
    face_index: index,
    type: "auto",
    confidence: 0.97,
    tag_id: person?.id ?? null,
    tag: person ? { id: person.id, label: person.label, pinned: person.pinned, birthDate: person.birthDate } : null,
    bounding_box: { x, y: 720 + index * 60, width: 760 - index * 120, height: 1010 - index * 160 },
    ref_image_width: 5131,
    ref_image_height: 3379,
    landmarks_5: null,
    embedding_status: "ready",
    cluster_id: null,
    crop_path: null,
    estimated_age_years: 42,
    estimated_gender: "male",
    age_gender_confidence: 0.96,
    age_gender_model: "visual",
  };
}

/** A tagged face, one with a suggested person and one without. A new detection finds no face. */
export async function mockViewerFaces(electronApp: ElectronApplication): Promise<void> {
  const faces = [faceInstance(0, PEOPLE[0]!, 2660), faceInstance(1, null, 1300), faceInstance(2, null, 400)];
  const suggestion: DesktopFacePersonTagSuggestion = { tagId: PEOPLE[1]!.id, tagLabel: PEOPLE[1]!.label, score: 0.82 };
  await electronApp.evaluate(
    ({ ipcMain }, { channels, items, suggested }) => {
      const replace = (channel: string, handler: (...args: unknown[]) => unknown): void => {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, (_event, ...args) => handler(...args));
      };
      replace(channels.listFaceInstancesForMediaItem, () => items);
      replace(channels.suggestPersonTagForFace, (request) =>
        (request as { faceInstanceId: string }).faceInstanceId === items[1]!.id ? suggested : null,
      );
      replace(channels.detectFacesForMediaItem, () => ({ success: true, faceCount: 0 }));
    },
    { channels: IPC_CHANNELS, items: faces, suggested: suggestion },
  );
}

/** Gives one photo a full record: AI analysis, a place, a rating and a date that comes from the path. */
export async function mockPhotoRecord(electronApp: ElectronApplication, page: Page, photo: string): Promise<void> {
  const record = await page.evaluate(
    async (sourcePath) => (await window.desktopApi.getMediaItemsByPaths([sourcePath]))[sourcePath]!,
    photo,
  );
  const full: DesktopMediaItemMetadata = {
    ...record,
    starRating: 4,
    fileCreatedAt: FILE_DATE.toISOString(),
    photoTakenAt: null,
    country: "Switzerland",
    locationArea: "Bern",
    locationArea2: "Interlaken-Oberhasli",
    city: "Innertkirchen",
    locationSource: "path_llm",
    aiMetadata: {
      image_analysis: {
        image_category: "person_or_people",
        title: "Man in a gorge",
        description:
          "A man in a red polo shirt leans on a railing above a glacier river, with steep rock walls and green moss behind him.",
        photo_estetic_quality: 7,
        is_low_quality: false,
        quality_issues: ["tilted_horizon"],
        edit_suggestions: [{ edit_type: "crop", priority: "low", reason: "Remove the empty area on the left." }],
      },
      path_extraction: { date: { start: "2014-08", precision: "month" } },
    },
  };
  await electronApp.evaluate(
    ({ ipcMain }, { channel, sourcePath, row }) => {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, () => ({ [sourcePath]: row }));
    },
    { channel: IPC_CHANNELS.getMediaItemsByPaths, sourcePath: photo, row: full },
  );
}
