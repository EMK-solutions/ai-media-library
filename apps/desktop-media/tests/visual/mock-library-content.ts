import path from "node:path";
import { pathToFileURL } from "node:url";
import type { ElectronApplication } from "@playwright/test";
import type { AlbumMediaItem } from "@emk/shared-contracts";
import { IPC_CHANNELS, type DesktopFaceInstance, type InvoiceReceiptDocumentRow } from "../../src/shared/ipc";
import { E2E_PHOTOS_DIR } from "../e2e/fixtures/e2e-photos-library";
import type { VisualLibrary } from "./visual-library";
import { PEOPLE } from "./visual-library-steps";

/** A photo of one person. The face box below fits only this picture. */
export const FACE_PHOTO = "face-detect-sample-01.jpg";

async function replaceHandlers(electronApp: ElectronApplication, results: Record<string, unknown>): Promise<void> {
  await electronApp.evaluate(({ ipcMain }, entries) => {
    for (const [channel, result] of Object.entries(entries)) {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, () => result);
    }
  }, results);
}

/** Issuer, date, total, currency, VAT percent, VAT amount. The last two totals are missing. */
const DOCUMENTS = [
  ["Bakery Sunrise", "2026-05-14", 18.4, "EUR", 7, 1.2],
  ["Northwind Design Studio AG", "2026-05-02", 1180, "CHF", 8.1, 88.42],
  ["City Market Co-op", "2026-04-27", 63.25, "EUR", 7, 4.14],
  ["Lakeside Garden Centre and Landscaping Supplies", "2026-04-18", 249.9, "EUR", 19, 39.9],
  ["Harbour Pharmacy", "2026-04-09", 17.3, "CHF", 2.6, 0.44],
  // Three decimals and a VAT that does not fit the total show the two hints of the table.
  ["Alpine Sports Rental", "2026-03-21", 142.505, "CHF", 8.1, 10.68],
  ["Old Mill Restaurant", "2026-03-15", 96, "EUR", 19, 42],
  ["Blue Line Railways", "2026-02-28", 58.8, "EUR", 7, 3.85],
  ["Corner Bookshop", "2026-02-11", 34.95, "EUR", 7, 2.29],
  ["Fresh Fields Grocery", "2026-01-30", 71.12, "EUR", null, null],
  ["Riverside Garage", "2026-01-19", null, null, null, null],
  [null, null, null, null, null, null],
] as const;

export async function mockDocuments(electronApp: ElectronApplication, library: VisualLibrary): Promise<void> {
  const pictures = [
    path.join(library.failed, "receipt-mock-01-german.jpg"),
    path.join(E2E_PHOTOS_DIR, "mock_invoice_01_gemini.png"),
    path.join(library.failed, "receipt-mock-02-french.jpg"),
  ];
  const rows = DOCUMENTS.map(
    ([issuer, invoiceDate, totalAmount, currency, vatPercent, vatAmount], index): InvoiceReceiptDocumentRow => {
      const sourcePath = pictures[index % pictures.length]!;
      return {
        id: `visual-document-${index}`,
        sourcePath,
        filename: path.basename(sourcePath),
        mediaKind: "image",
        issuer,
        invoiceDate,
        totalAmount,
        currency,
        vatPercent,
        vatAmount,
      };
    },
  );
  await replaceHandlers(electronApp, {
    [IPC_CHANNELS.countInvoiceReceiptDocuments]: rows.length,
    [IPC_CHANNELS.listInvoiceReceiptDocuments]: { total: rows.length, rows },
  });
}

/** Every photo gets the same face, so open only FACE_PHOTO. */
export async function mockTaggedFace(electronApp: ElectronApplication): Promise<void> {
  const { id, label, pinned, birthDate } = PEOPLE[0]!;
  const face: DesktopFaceInstance = {
    id: "visual-face",
    media_item_id: "visual-face-photo",
    face_index: 0,
    type: "auto",
    confidence: 0.97,
    tag_id: id,
    tag: { id, label, pinned, birthDate },
    bounding_box: { x: 2660, y: 720, width: 760, height: 1010 },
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
  await replaceHandlers(electronApp, { [IPC_CHANNELS.listFaceInstancesForMediaItem]: [face] });
}

export async function mockSmartAlbumItems(electronApp: ElectronApplication, library: VisualLibrary): Promise<void> {
  const photos: ReadonlyArray<readonly [folder: string, name: string, starRating: number | null]> = [
    [library.done, FACE_PHOTO, 5],
    [library.done, "20230810_141737.jpg", 4],
    [library.inProgress, "IMG-20220802-WA0016.jpg", 3],
    [library.done, "20191013_142053.jpg", 4],
    [library.inProgress, "20210724_074059.jpg", null],
    [library.done, "20200821_101037.jpg", 3],
  ];
  const rows = photos.map(([folder, name, starRating], index): AlbumMediaItem => {
    const sourcePath = path.join(folder, name);
    return {
      id: `visual-smart-item-${index}`,
      sourcePath,
      title: name,
      imageUrl: pathToFileURL(sourcePath).toString(),
      mediaKind: "image",
      starRating,
      width: null,
      height: null,
    };
  });
  await replaceHandlers(electronApp, { [IPC_CHANNELS.listSmartAlbumItems]: { rows, totalCount: rows.length } });
}
