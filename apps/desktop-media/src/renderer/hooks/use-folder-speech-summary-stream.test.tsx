// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderAiPipelineCounts, FolderSpeechSummaryStreamEvent } from "../../shared/ipc";
import { FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS } from "../../shared/ipc";
import { useFolderSpeechSummaryStream } from "./use-folder-speech-summary-stream";

function speechCounts(): FolderAiPipelineCounts {
  return {
    doneCount: 2,
    failedCount: 0,
    totalImages: 3,
    label: "partial",
    languageCount: 1,
    topLanguages: [{ code: "en", count: 2 }],
  };
}

describe("useFolderSpeechSummaryStream", () => {
  const progressListeners: Array<(payload: FolderSpeechSummaryStreamEvent) => void> = [];

  beforeEach(() => {
    progressListeners.length = 0;
    (
      window as unknown as {
        desktopApi: typeof window.desktopApi;
      }
    ).desktopApi = {
      startFolderSpeechSummaryStream: vi.fn(async (_fp: string, jobId: string) => ({
        folderPath: "C:\\videos",
        jobId,
        rows: [
          {
            rowId: FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.singleFolder,
            folderPath: "C:\\videos",
            name: "",
            recursive: false,
          },
        ],
      })),
      cancelFolderSpeechSummaryStream: vi.fn(async () => true),
      onFolderSpeechSummaryProgress: vi.fn((cb: (payload: FolderSpeechSummaryStreamEvent) => void) => {
        progressListeners.push(cb);
        return (): void => {
          const index = progressListeners.indexOf(cb);
          if (index >= 0) progressListeners.splice(index, 1);
        };
      }),
    } as unknown as typeof window.desktopApi;
  });

  it("loads the selected scope before any subfolder rows", async () => {
    const startMock = vi.mocked(
      window.desktopApi as unknown as { startFolderSpeechSummaryStream: ReturnType<typeof vi.fn> },
    ).startFolderSpeechSummaryStream;

    startMock.mockImplementation(async (_fp: string, jobId: string, scope: string) => {
      const rows =
        scope === "subfolders"
          ? []
          : [
              {
                rowId: FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.singleFolder,
                folderPath: "C:\\videos",
                name: "",
                recursive: false,
              },
            ];
      queueMicrotask(() => {
        if (scope !== "subfolders") {
          for (const listener of progressListeners) {
            listener({
              kind: "row",
              jobId,
              rowId: FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.singleFolder,
              speech: speechCounts(),
            });
          }
        }
        for (const listener of progressListeners) {
          listener({ kind: "done", jobId });
        }
      });
      return { folderPath: "C:\\videos", jobId, rows };
    });

    const { result } = renderHook(() => useFolderSpeechSummaryStream("C:\\videos", true));

    await waitFor(() => {
      expect(result.current.allDone).toBe(true);
    });

    expect(startMock).toHaveBeenCalledTimes(1);
    expect(startMock).toHaveBeenCalledWith("C:\\videos", expect.any(String), "selected");
    expect(result.current.speechByRowId[FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.singleFolder]?.languageCount).toBe(1);

    act(() => {
      result.current.requestSubfolders();
    });

    await waitFor(() => {
      expect(startMock).toHaveBeenCalledTimes(2);
    });
    expect(startMock).toHaveBeenLastCalledWith("C:\\videos", expect.any(String), "subfolders");
  });
});
