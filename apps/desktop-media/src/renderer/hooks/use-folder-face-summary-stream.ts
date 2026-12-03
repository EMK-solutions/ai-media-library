import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import type {
  FolderAiCoverageReport,
  FolderFaceSummary,
  FolderFaceSummaryStreamEvent,
  FolderFaceSummaryStreamRowSpec,
  FolderFaceSummaryStreamScope,
} from "../../shared/ipc";

function applyFaceStreamEvent(
  payload: FolderFaceSummaryStreamEvent,
  setSummariesByRowId: Dispatch<SetStateAction<Record<string, FolderFaceSummary>>>,
  setCoverageByRowId: Dispatch<SetStateAction<Record<string, FolderAiCoverageReport>>>,
  onFinished: (errorMessage: string | null) => void,
): void {
  if (payload.kind === "coverage") {
    flushSync(() => {
      setCoverageByRowId((prev) => ({ ...prev, [payload.rowId]: payload.coverage }));
    });
    return;
  }
  if (payload.kind === "summary") {
    flushSync(() => {
      setSummariesByRowId((prev) => ({ ...prev, [payload.rowId]: payload.summary }));
    });
    return;
  }
  if (payload.kind === "row") {
    flushSync(() => {
      setSummariesByRowId((prev) => ({ ...prev, [payload.rowId]: payload.summary }));
      setCoverageByRowId((prev) => ({ ...prev, [payload.rowId]: payload.coverage }));
    });
    return;
  }
  if (payload.kind === "done") {
    onFinished(null);
    return;
  }
  onFinished(payload.message === "cancelled" ? null : payload.message);
}

export interface UseFolderFaceSummaryStreamResult {
  rowSpecs: FolderFaceSummaryStreamRowSpec[];
  summariesByRowId: Record<string, FolderFaceSummary>;
  coverageByRowId: Record<string, FolderAiCoverageReport>;
  allDone: boolean;
  streamError: string | null;
  subfoldersLoading: boolean;
  refresh: () => void;
  requestSubfolders: () => void;
}

export function useFolderFaceSummaryStream(
  folderPath: string,
  enabled: boolean,
): UseFolderFaceSummaryStreamResult {
  const [rowSpecs, setRowSpecs] = useState<FolderFaceSummaryStreamRowSpec[]>([]);
  const [summariesByRowId, setSummariesByRowId] = useState<Record<string, FolderFaceSummary>>({});
  const [coverageByRowId, setCoverageByRowId] = useState<Record<string, FolderAiCoverageReport>>({});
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
      setSummariesByRowId({});
      setCoverageByRowId({});
      setAllDone(false);
      setStreamError(null);
      activeJobIdRef.current = null;
      return;
    }

    const normalized = folderPath.trim();
    const myJobId = crypto.randomUUID();
    activeJobIdRef.current = myJobId;

    setRowSpecs([]);
    setSummariesByRowId({});
    setCoverageByRowId({});
    setAllDone(false);
    setStreamError(null);

    const unsubscribe = window.desktopApi.onFolderFaceSummaryProgress((payload: FolderFaceSummaryStreamEvent) => {
      if (payload.jobId !== myJobId || activeJobIdRef.current !== myJobId) return;
      applyFaceStreamEvent(payload, setSummariesByRowId, setCoverageByRowId, (errorMessage) => {
        setAllDone(true);
        if (errorMessage) setStreamError(errorMessage);
      });
    });

    void (async (): Promise<void> => {
      try {
        const start = await window.desktopApi.startFolderFaceSummaryStream(normalized, myJobId, "selected");
        if (activeJobIdRef.current !== myJobId) {
          await window.desktopApi.cancelFolderFaceSummaryStream(start.jobId);
          return;
        }
        setRowSpecs(start.rows);
      } catch {
        if (activeJobIdRef.current === myJobId) {
          setStreamError("Could not load face summary.");
          setAllDone(true);
        }
      }
    })();

    return () => {
      unsubscribe();
      if (activeJobIdRef.current === myJobId) {
        void window.desktopApi.cancelFolderFaceSummaryStream(myJobId);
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

    const unsubscribe = window.desktopApi.onFolderFaceSummaryProgress((payload: FolderFaceSummaryStreamEvent) => {
      if (payload.jobId !== myJobId || subfolderJobIdRef.current !== myJobId) return;
      applyFaceStreamEvent(payload, setSummariesByRowId, setCoverageByRowId, (errorMessage) => {
        setSubfoldersLoading(false);
        if (errorMessage) setStreamError(errorMessage);
      });
    });

    void (async (): Promise<void> => {
      try {
        const scope: FolderFaceSummaryStreamScope = "subfolders";
        await window.desktopApi.startFolderFaceSummaryStream(normalized, myJobId, scope);
        if (subfolderJobIdRef.current !== myJobId) {
          await window.desktopApi.cancelFolderFaceSummaryStream(myJobId);
        }
      } catch {
        if (subfolderJobIdRef.current === myJobId) {
          setStreamError("Could not load face summary.");
          setSubfoldersLoading(false);
        }
      }
    })();

    return () => {
      unsubscribe();
      if (subfolderJobIdRef.current === myJobId) {
        void window.desktopApi.cancelFolderFaceSummaryStream(myJobId);
        subfolderJobIdRef.current = null;
      }
    };
  }, [enabled, folderPath, refreshToken, subfoldersRequested]);

  return {
    rowSpecs,
    summariesByRowId,
    coverageByRowId,
    allDone,
    streamError,
    subfoldersLoading,
    refresh,
    requestSubfolders,
  };
}
