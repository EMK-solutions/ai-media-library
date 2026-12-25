import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { ArrowLeft } from "lucide-react";
import type { FindSimilarImagesResultRow } from "../../../shared/ipc";
import type { ViewerItemListEntry } from "@emk/media-store";
import { PeoplePaginationBar } from "../people-pagination-bar";
import { toFileUrl } from "../face-cluster-utils";
import { ALBUM_ITEMS_PAGE_SIZE } from "../DesktopAlbumDetailPanel";
import type { DesktopStore } from "../../stores/desktop-store";
import { useDesktopStore } from "../../stores/desktop-store";
import { buttonClass } from "../ui/button-class";
import { Notice } from "../ui/notice";
import { PageHeader } from "../ui/page-header";
import { inferMediaTypeFromPath, SimilarImagesResults } from "./similar-images-results";
import { SimilarImagesViewModeToggle } from "./similar-images-view-mode-toggle";

export const SIMILAR_IMAGES_THRESHOLD_PERCENTS = [95, 90, 85, 80, 75, 70] as const;

export const SIMILAR_IMAGES_PAGE_SIZE = ALBUM_ITEMS_PAGE_SIZE;

export interface SimilarImagesSession {
  sourcePath: string;
  minSimilarity: number;
}

export function DesktopSimilarImagesWorkspace({
  store,
  session,
  currentPage,
  onPageChange,
  onClose,
  onMinSimilarityChange,
}: {
  store: DesktopStore;
  session: SimilarImagesSession;
  currentPage: number;
  onPageChange: (page: number) => void;
  onClose: () => void;
  onMinSimilarityChange: (minSimilarity: number) => void;
}): ReactElement {
  const viewMode = useDesktopStore((s) => s.viewMode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<FindSimilarImagesResultRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void window.desktopApi
      .findSimilarImages({
        sourcePath: session.sourcePath,
        minSimilarity: session.minSimilarity,
      })
      .then((response) => {
        if (cancelled) return;
        if (response.ok) {
          setResults(response.results);
        } else {
          setResults([]);
          setError(response.error);
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setResults([]);
        setError("Could not load similar images.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session.sourcePath, session.minSimilarity]);

  const viewerEntries: ViewerItemListEntry[] = useMemo(
    () =>
      results.map((row) => {
        const url = toFileUrl(row.path);
        const mediaType = inferMediaTypeFromPath(row.path);
        return {
          id: row.path,
          sourcePath: row.path,
          title: row.name,
          storage_url: url,
          thumbnail_url: url,
          mediaItemId: row.mediaItemId,
          mediaType,
        };
      }),
    [results],
  );

  const totalPages = Math.max(1, Math.ceil(results.length / SIMILAR_IMAGES_PAGE_SIZE));
  const safePage = Math.min(Math.max(0, currentPage), totalPages - 1);
  const pageSlice = useMemo(() => {
    const start = safePage * SIMILAR_IMAGES_PAGE_SIZE;
    return results.slice(start, start + SIMILAR_IMAGES_PAGE_SIZE);
  }, [results, safePage]);

  useEffect(() => {
    if (results.length === 0) return;
    const maxPage = Math.max(0, Math.ceil(results.length / SIMILAR_IMAGES_PAGE_SIZE) - 1);
    if (currentPage > maxPage) {
      onPageChange(maxPage);
    }
  }, [results.length, currentPage, onPageChange]);

  const openViewerAtGlobalIndex = useCallback(
    (globalIndex: number): void => {
      store.getState().openViewer(globalIndex, "search", {
        itemListOverride: viewerEntries,
        autoPlayInitialVideo:
          inferMediaTypeFromPath(results[globalIndex]?.path ?? "") === "video",
      });
    },
    [results, store, viewerEntries],
  );

  const thresholdChip = (percent: number): ReactElement => {
    const min = percent / 100;
    const selected = Math.abs(session.minSimilarity - min) < 0.0001;
    return (
      <button
        key={percent}
        type="button"
        className={buttonClass({ size: "sm", selected })}
        onClick={() => onMinSimilarityChange(min)}
      >
        {percent}%
      </button>
    );
  };

  let body: ReactNode;
  if (loading) {
    body = (
      <div className="flex items-center gap-2 p-6 text-muted-foreground" role="status">
        <div
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden
        />
        <span>Finding similar images…</span>
      </div>
    );
  } else if (error) {
    body = <Notice tone="failed" className="m-4">{error}</Notice>;
  } else if (results.length === 0) {
    body = (
      <div className="p-6 text-sm text-muted-foreground">
        No images match this similarity level. Try a lower threshold or index more photos for AI search.
      </div>
    );
  } else {
    body = (
      <SimilarImagesResults
        rows={pageSlice}
        viewMode={viewMode}
        onOpen={(localIndex) => openViewerAtGlobalIndex(safePage * SIMILAR_IMAGES_PAGE_SIZE + localIndex)}
      />
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2">
        <button
          type="button"
          className={buttonClass({ variant: "ghost", size: "icon" })}
          onClick={onClose}
          aria-label="Back"
          title="Back"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </button>
        <PageHeader
          level={2}
          title="Similar images"
          className="min-w-0 flex-1"
          actions={
            <SimilarImagesViewModeToggle
              viewMode={viewMode}
              onViewModeChange={(mode) => store.getState().setViewMode(mode)}
            />
          }
        />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2">
        <div className="text-sm text-muted-foreground">Similarity level</div>
        <div className="flex flex-wrap gap-2">{SIMILAR_IMAGES_THRESHOLD_PERCENTS.map(thresholdChip)}</div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{body}</div>
      {!loading && !error && results.length > 0 ? (
        <div className="shrink-0 px-4 pb-4 pt-2">
          <PeoplePaginationBar
            ariaLabel="Similar images pagination"
            currentPage={safePage}
            totalItems={results.length}
            pageSize={SIMILAR_IMAGES_PAGE_SIZE}
            onPageChange={onPageChange}
          />
        </div>
      ) : null}
    </div>
  );
}
