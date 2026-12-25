import { useCallback, useEffect, useState } from "react";
import type { DesktopMediaItemMetadata, FolderAiFailedFileItem, FolderAiPipelineKind } from "../../shared/ipc";
import { UI_TEXT } from "../lib/ui-text";
import type { FailedListContext } from "../types/folder-ai-summary-types";

export interface FolderAiFailedListState {
  /** The list on screen. Null while the dashboard itself is shown. */
  context: FailedListContext | null;
  pipelineLabel: string;
  loading: boolean;
  error: string | null;
  items: FolderAiFailedFileItem[];
  metaByPath: Record<string, DesktopMediaItemMetadata>;
  open: (folderPath: string, pipeline: FolderAiPipelineKind, recursive: boolean, folderLabel: string) => void;
  reload: () => void;
  close: () => void;
}

function failedListPipelineLabel(pipeline: FolderAiPipelineKind | undefined): string {
  if (pipeline === "photo") return UI_TEXT.folderAiSummaryColumnPhoto;
  if (pipeline === "face") return UI_TEXT.folderAiSummaryColumnFace;
  if (pipeline === "speech") return UI_TEXT.folderAiSummaryTabSpeechToText;
  return UI_TEXT.folderAiSummaryColumnSemantic;
}

/** The files that failed in one job of one folder, opened from a failed count of the dashboard. */
export function useFolderAiFailedList(): FolderAiFailedListState {
  const [failedListContext, setFailedListContext] = useState<FailedListContext | null>(null);
  const [failedListLoading, setFailedListLoading] = useState(false);
  const [failedListError, setFailedListError] = useState<string | null>(null);
  const [failedListItems, setFailedListItems] = useState<FolderAiFailedFileItem[]>([]);
  const [failedListMetaByPath, setFailedListMetaByPath] = useState<Record<string, DesktopMediaItemMetadata>>({});

  useEffect(() => {
    if (failedListItems.length === 0) {
      setFailedListMetaByPath({});
      return;
    }
    let cancelled = false;
    const loadMeta = async (): Promise<void> => {
      try {
        const byPath = await window.desktopApi.getMediaItemsByPaths(failedListItems.map((item) => item.path));
        if (!cancelled) setFailedListMetaByPath(byPath);
      } catch {
        if (!cancelled) setFailedListMetaByPath({});
      }
    };
    void loadMeta();
    return () => {
      cancelled = true;
    };
  }, [failedListItems]);

  const loadFailedList = useCallback(async (context: FailedListContext): Promise<void> => {
    setFailedListLoading(true);
    setFailedListError(null);
    try {
      const items = await window.desktopApi.getFolderAiFailedFiles(
        context.folderPath,
        context.pipeline,
        context.recursive,
      );
      setFailedListItems(items);
    } catch {
      setFailedListItems([]);
      setFailedListError(UI_TEXT.folderAiSummaryFailedListError);
    } finally {
      setFailedListLoading(false);
    }
  }, []);

  const openFailedList = useCallback(
    (targetFolderPath: string, pipeline: FolderAiPipelineKind, recursive: boolean, folderLabel: string): void => {
      const context: FailedListContext = { folderPath: targetFolderPath, pipeline, recursive, folderLabel };
      setFailedListContext(context);
      void loadFailedList(context);
    },
    [loadFailedList],
  );

  return {
    context: failedListContext,
    pipelineLabel: failedListPipelineLabel(failedListContext?.pipeline),
    loading: failedListLoading,
    error: failedListError,
    items: failedListItems,
    metaByPath: failedListMetaByPath,
    open: openFailedList,
    reload: () => {
      if (failedListContext) void loadFailedList(failedListContext);
    },
    close: () => setFailedListContext(null),
  };
}
