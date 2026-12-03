import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type {
  FolderAiPipelineCounts,
  FolderSpeechSummaryStreamEvent,
  FolderSpeechSummaryStreamRowSpec,
  FolderSpeechSummaryStreamScope,
} from "../../shared/ipc";

export interface UseFolderSpeechSummaryStreamResult {
  rowSpecs: FolderSpeechSummaryStreamRowSpec[];
  speechByRowId: Record<string, FolderAiPipelineCounts>;
  allDone: boolean;
  streamError: string | null;
  subfoldersLoading: boolean;
  refresh: () => void;
  requestSubfolders: () => void;
}

export function useFolderSpeechSummaryStream(
  folderPath: string,
  enabled: boolean,
): UseFolderSpeechSummaryStreamResult {
  const [rowSpecs, setRowSpecs] = useState<FolderSpeechSummaryStreamRowSpec[]>([]);
  const [speechByRowId, setSpeechByRowId] = useState<Record<string, FolderAiPipelineCounts>>({});
  const [allDone, setAllDone] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [subfoldersRequested, setSubfoldersRequested] = useState(false);
  const [subfoldersLoading, setSubfoldersLoading] = useState(false);
  const activeJobIdRef = useRef<string | null>(null);
  const subfolderJobIdRef = useRef<string | null>(null);
  const folderPathRef = useRef(folderPath);

  const refresh = useCallback((): void => {
    setRefreshToken((n) => n + 1);
  }, []);

  const requestSubfolders = useCallback((): void => {
    setSubfoldersRequested(true);
  }, []);

  if (folderPathRef.current !== folderPath) {
    folderPathRef.current = folderPath;
    if (subfoldersRequested) setSubfoldersRequested(false);
  }

  useEffect(() => {
    if (!enabled || !folderPath.trim()) {
      setRowSpecs([]);
      setSpeechByRowId({});
      setAllDone(false);
      setStreamError(null);
      activeJobIdRef.current = null;
      return;
    }

    const normalized = folderPath.trim();
    const myJobId = crypto.randomUUID();
    activeJobIdRef.current = myJobId;

    setRowSpecs([]);
    setSpeechByRowId({});
    setAllDone(false);
    setStreamError(null);

    const unsubscribe = window.desktopApi.onFolderSpeechSummaryProgress((payload: FolderSpeechSummaryStreamEvent) => {
      if (payload.jobId !== myJobId || activeJobIdRef.current !== myJobId) return;
      if (payload.kind === "row") {
        flushSync(() => {
          setSpeechByRowId((prev) => ({ ...prev, [payload.rowId]: payload.speech }));
        });
      } else if (payload.kind === "done") {
        setAllDone(true);
      } else if (payload.kind === "error") {
        setAllDone(true);
        setStreamError(payload.message === "cancelled" ? null : payload.message);
      }
    });

    void (async (): Promise<void> => {
      try {
        const start = await window.desktopApi.startFolderSpeechSummaryStream(normalized, myJobId, "selected");
        if (activeJobIdRef.current !== myJobId) {
          await window.desktopApi.cancelFolderSpeechSummaryStream(start.jobId);
          return;
        }
        setRowSpecs(start.rows);
      } catch {
        if (activeJobIdRef.current === myJobId) {
          setStreamError("Could not load speech summary.");
          setAllDone(true);
        }
      }
    })();

    return () => {
      unsubscribe();
      if (activeJobIdRef.current === myJobId) {
        void window.desktopApi.cancelFolderSpeechSummaryStream(myJobId);
        activeJobIdRef.current = null;
      }
    };
  }, [enabled, folderPath, refreshToken]);

  useEffect(() => {
    if (!enabled || !folderPath.trim() || !subfoldersRequested) {
      setSubfoldersLoading(false);
      subfolderJobIdRef.current = null;
      return;
    }

    const normalized = folderPath.trim();
    const myJobId = crypto.randomUUID();
    subfolderJobIdRef.current = myJobId;
    setSubfoldersLoading(true);

    const unsubscribe = window.desktopApi.onFolderSpeechSummaryProgress((payload: FolderSpeechSummaryStreamEvent) => {
      if (payload.jobId !== myJobId || subfolderJobIdRef.current !== myJobId) return;
      if (payload.kind === "row") {
        flushSync(() => {
          setSpeechByRowId((prev) => ({ ...prev, [payload.rowId]: payload.speech }));
        });
      } else if (payload.kind === "done") {
        setSubfoldersLoading(false);
      } else if (payload.kind === "error") {
        setSubfoldersLoading(false);
        if (payload.message !== "cancelled") setStreamError(payload.message);
      }
    });

    void (async (): Promise<void> => {
      try {
        const scope: FolderSpeechSummaryStreamScope = "subfolders";
        await window.desktopApi.startFolderSpeechSummaryStream(normalized, myJobId, scope);
        if (subfolderJobIdRef.current !== myJobId) {
          await window.desktopApi.cancelFolderSpeechSummaryStream(myJobId);
        }
      } catch {
        if (subfolderJobIdRef.current === myJobId) {
          setStreamError("Could not load speech summary.");
          setSubfoldersLoading(false);
        }
      }
    })();

    return () => {
      unsubscribe();
      if (subfolderJobIdRef.current === myJobId) {
        void window.desktopApi.cancelFolderSpeechSummaryStream(myJobId);
        subfolderJobIdRef.current = null;
      }
    };
  }, [enabled, folderPath, refreshToken, subfoldersRequested]);

  return {
    rowSpecs,
    speechByRowId,
    allDone,
    streamError,
    subfoldersLoading,
    refresh,
    requestSubfolders,
  };
}
