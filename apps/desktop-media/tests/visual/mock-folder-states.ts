import path from "node:path";
import { pathToFileURL } from "node:url";
import type { ElectronApplication } from "@playwright/test";
import { folderStatusProgressFromCoverage, type FolderStatusJobId } from "../../src/shared/folder-status";
import {
  FOLDER_FACE_SUMMARY_STREAM_ROW_IDS,
  folderFaceSummarySubfolderRowId,
  IPC_CHANNELS,
  type FolderAiFailedFileItem,
  type FolderAiWronglyRotatedImageItem,
  type FolderFaceSummaryStreamRowSpec,
} from "../../src/shared/ipc";
import { E2E_PHOTOS_DIR } from "../e2e/fixtures/e2e-photos-library";
import { faceSummary, FIXED_TIME, overviewReport, treeScanSummary } from "./folder-state-details";
import { coverageReport, FOLDER_STATES } from "./folder-state-reports";
import type { VisualLibrary } from "./visual-library";

function subfolderPaths(library: VisualLibrary): string[] {
  const { root, ...subfolders } = library;
  return Object.values(subfolders as Record<string, string>)
    .filter((folderPath) => folderPath !== root)
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
}

function streamRows(library: VisualLibrary): Record<string, FolderFaceSummaryStreamRowSpec[]> {
  const { selectedRecursive, selectedDirect, singleFolder } = FOLDER_FACE_SUMMARY_STREAM_ROW_IDS;
  const subfolders = subfolderPaths(library);
  const root = { folderPath: library.root, name: "" };
  const rows: Record<string, FolderFaceSummaryStreamRowSpec[]> = {
    [library.root]: [
      { ...root, rowId: selectedRecursive, recursive: true },
      { ...root, rowId: selectedDirect, recursive: false },
      ...subfolders.map((folderPath) => ({
        rowId: folderFaceSummarySubfolderRowId(folderPath),
        folderPath,
        name: path.basename(folderPath),
        recursive: true,
      })),
    ],
  };
  for (const folderPath of subfolders) {
    rows[folderPath] = [{ rowId: singleFolder, folderPath, name: "", recursive: false }];
  }
  return rows;
}

function failedFiles(library: VisualLibrary): FolderAiFailedFileItem[] {
  return [
    ["receipt-mock-02-french.jpg", "Image could not be decoded: unexpected end of file"],
    ["rotated-bw-02.jpg", "The model did not answer within 60 seconds"],
  ].map(([name, error]) => ({
    path: path.join(library.failed, name!),
    name: name!,
    mediaKind: "image",
    failedAt: FIXED_TIME,
    error: error!,
  }));
}

/** Pictures that really lie on their side, each with the turn that puts them upright. */
function wronglyRotatedImages(library: VisualLibrary): FolderAiWronglyRotatedImageItem[] {
  const scans = path.resolve(E2E_PHOTOS_DIR, "../rotation-crop");
  const files = [
    [library.failed, "rotated-bw-01.jpg", 270],
    [library.failed, "rotated-bw-02.jpg", 90],
    [library.done, "20230810_141737.jpg", 270],
    [scans, "media01.jpg", 270],
    [scans, "media02.jpg", 90],
    [scans, "media03.jpg", 270],
  ] as const;
  return files.map(([folderPath, name, rotationAngleClockwise], index) => ({
    id: `visual-rotated-${index}`,
    sourcePath: path.join(folderPath, name),
    name,
    imageUrl: pathToFileURL(path.join(folderPath, name)).toString(),
    folderPathRelative: path.basename(folderPath === scans ? library.failed : folderPath),
    rotationAngleClockwise,
    cropRel: null,
    confidence: 0.98 - index / 100,
    orientationDetectionProcessedAt: FIXED_TIME,
  }));
}

/** Replaces the handlers behind the tree icons, the strip and the dashboard with fixed states. */
export async function mockFolderStates(
  electronApp: ElectronApplication,
  library: VisualLibrary,
  folderStates = FOLDER_STATES,
): Promise<void> {
  const subfolders = subfolderPaths(library);
  const states = (Object.keys(folderStates) as Array<keyof VisualLibrary>).map((key) => {
    const folderPath = library[key];
    const isRoot = key === "root";
    const coverage = coverageReport(folderPath, folderStates[key]);
    return {
      folderPath,
      coverage,
      progress: folderStatusProgressFromCoverage(coverage),
      faces: faceSummary(folderPath, folderStates[key]),
      overview: overviewReport(folderPath, isRoot),
      treeScan: treeScanSummary(isRoot ? subfolders : []),
    };
  });
  const payload = {
    channels: IPC_CHANNELS,
    states,
    rows: streamRows(library),
    failedFiles: failedFiles(library),
    rotated: wronglyRotatedImages(library),
  };
  // Runs in the main process, so it must not reference anything outside its own body.
  await electronApp.evaluate(({ ipcMain }, data) => {
    const { channels } = data;
    const replace = (channel: string, handler: Parameters<typeof ipcMain.handle>[1]): void => {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, handler);
    };
    const stateOf = (folderPath: string): (typeof data.states)[number] => {
      const state = data.states.find((entry) => entry.folderPath === folderPath);
      if (!state) throw new Error(`No mocked state for ${folderPath}`);
      return state;
    };
    const coverageOf = (folderPath: string, recursive: boolean) => ({ ...stateOf(folderPath).coverage, recursive });

    replace(channels.getFolderAiCoverage, (_event, folderPath: string, recursive: boolean) =>
      coverageOf(folderPath, recursive),
    );
    replace(channels.getFolderStatusProgress, (_event, folderPaths: string[], jobs: FolderStatusJobId[]) =>
      Object.fromEntries(
        folderPaths.map((folderPath) => {
          const { progress } = stateOf(folderPath);
          return [folderPath, Object.fromEntries(jobs.map((job) => [job, progress[job]]))];
        }),
      ),
    );
    replace(channels.getFolderAiSummaryCache, () => null);
    replace(channels.saveFolderAiSummaryCache, () => null);
    replace(channels.getFolderAiSummaryOverview, (_event, folderPath: string) => stateOf(folderPath).overview);
    replace(channels.getFolderTreeScanSummary, (_event, folderPath: string) => stateOf(folderPath).treeScan);
    replace(channels.getFolderAiFailedFiles, () => data.failedFiles);
    replace(channels.getFolderAiWronglyRotatedImages, (_event, request: { page: number; pageSize: number }) => ({
      items: data.rotated.slice((request.page - 1) * request.pageSize, request.page * request.pageSize),
      total: data.rotated.length,
      page: request.page,
      pageSize: request.pageSize,
    }));

    type Row = (typeof data.rows)[string][number];
    const replaceStream = (channel: string, progressChannel: string, rowPayload: (row: Row) => object): void => {
      replace(channel, (event, folderPath: string, jobId: string) => {
        const rows = data.rows[folderPath] ?? [];
        // The renderer needs the row specs first, so the rows follow after this handler has returned.
        setTimeout(() => {
          for (const row of rows) {
            event.sender.send(progressChannel, { kind: "row", jobId, rowId: row.rowId, ...rowPayload(row) });
          }
          event.sender.send(progressChannel, { kind: "done", jobId });
        }, 0);
        return { folderPath, jobId, rows };
      });
    };
    replaceStream(channels.startFolderAiSummaryStream, channels.folderAiSummaryStreamProgress, (row) => ({
      coverage: coverageOf(row.folderPath, row.recursive),
    }));
    replaceStream(channels.startFolderFaceSummaryStream, channels.folderFaceSummaryProgress, (row) => ({
      coverage: coverageOf(row.folderPath, row.recursive),
      summary: { ...stateOf(row.folderPath).faces, recursive: row.recursive },
    }));
    replaceStream(channels.startFolderSpeechSummaryStream, channels.folderSpeechSummaryProgress, (row) => ({
      speech: stateOf(row.folderPath).coverage.speech,
    }));
  }, payload);
}
