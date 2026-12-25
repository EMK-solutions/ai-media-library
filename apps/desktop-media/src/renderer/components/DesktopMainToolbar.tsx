import type { Dispatch, ReactElement, RefObject, SetStateAction } from "react";
import { Filter, Grid3X3, List, MoreVertical, Search, Tv } from "lucide-react";
import type { ThumbnailQuickFilterState } from "@emk/media-metadata-core";
import { DesktopActionsMenu } from "./DesktopActionsMenu";
import { DesktopFolderAiPipelineStrip } from "./DesktopFolderAiPipelineStrip";
import { QuickFiltersMenu } from "./QuickFiltersMenu";
import { ToolbarIconButton } from "./ToolbarIconButton";
import type { DesktopPipelineHandlers } from "../hooks/use-desktop-pipeline-handlers";
import { UI_TEXT } from "../lib/ui-text";
import type { MainPaneViewMode } from "../types/app-types";
import type { DesktopStore, DesktopStoreState } from "../stores/desktop-store";

interface DesktopMainToolbarProps {
  store: DesktopStore;
  selectedFolderLabel: string;
  quickFiltersActiveCount: number;
  mediaItemsLength: number;
  filteredMediaItemsLength: number;
  semanticModeActive: boolean;
  /** Count after similarity gate (denominator for search-mode filter summary). */
  displaySemanticResultsCount: number;
  filteredDisplaySemanticResultsCount: number;
  selectedFolder: string | null;
  onOpenFolderAiSummary: (folderPath: string) => void;
  mediaImagesCount: number;
  mediaVideosCount: number;
  aiPipelineStripRefreshKey: string;
  semanticPanelOpen: boolean;
  quickFiltersMenuOpen: boolean;
  setQuickFiltersMenuOpen: Dispatch<SetStateAction<boolean>>;
  quickFiltersMenuWrapRef: RefObject<HTMLDivElement | null>;
  quickFilters: ThumbnailQuickFilterState;
  setQuickFilters: Dispatch<SetStateAction<ThumbnailQuickFilterState>>;
  viewMode: DesktopStoreState["viewMode"];
  actionsMenuOpen: boolean;
  setActionsMenuOpen: Dispatch<SetStateAction<boolean>>;
  actionsMenuWrapRef: RefObject<HTMLDivElement | null>;
  setMainPaneViewMode: Dispatch<SetStateAction<MainPaneViewMode>>;
  onOpenImageEditSuggestions?: () => void;
  pipeline: DesktopPipelineHandlers;
  tvBroadcastEnabled?: boolean;
  tvBroadcastActive?: boolean;
  onTvBroadcastClick?: () => void;
}

export function DesktopMainToolbar({
  store,
  selectedFolderLabel,
  quickFiltersActiveCount,
  mediaItemsLength,
  filteredMediaItemsLength,
  semanticModeActive,
  displaySemanticResultsCount,
  filteredDisplaySemanticResultsCount,
  selectedFolder,
  onOpenFolderAiSummary,
  mediaImagesCount,
  mediaVideosCount,
  aiPipelineStripRefreshKey,
  semanticPanelOpen,
  quickFiltersMenuOpen,
  setQuickFiltersMenuOpen,
  quickFiltersMenuWrapRef,
  quickFilters,
  setQuickFilters,
  viewMode,
  actionsMenuOpen,
  setActionsMenuOpen,
  actionsMenuWrapRef,
  setMainPaneViewMode,
  onOpenImageEditSuggestions,
  pipeline,
  tvBroadcastEnabled = false,
  tvBroadcastActive = false,
  onTvBroadcastClick,
}: DesktopMainToolbarProps): ReactElement {
  const filteredCount = semanticModeActive ? filteredDisplaySemanticResultsCount : filteredMediaItemsLength;
  const totalCount = semanticModeActive ? displaySemanticResultsCount : mediaItemsLength;
  const showFilterCount = quickFiltersActiveCount > 0 && totalCount > 0;

  return (
    <header className="panel-header flex shrink-0 flex-col gap-2 border-b border-border px-4 py-2">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className="min-w-0 truncate text-xs text-muted-foreground" title={selectedFolderLabel}>
          {selectedFolderLabel}
        </span>
        <div className="relative flex shrink-0 gap-1">
          <ToolbarIconButton
            title={UI_TEXT.semanticOpen}
            ariaExpanded={semanticPanelOpen}
            ariaPressed={semanticModeActive}
            isActive={semanticModeActive}
            onClick={() => {
              setMainPaneViewMode("media");
              store.getState().toggleSemanticPanel();
            }}
          >
            <Search size={16} aria-hidden="true" />
          </ToolbarIconButton>
          <div className="relative" ref={quickFiltersMenuWrapRef}>
            <ToolbarIconButton
              dataTestId="desktop-quick-filters-trigger"
              title={quickFiltersMenuOpen ? UI_TEXT.filterMenuClose : UI_TEXT.filterMenuOpen}
              ariaExpanded={quickFiltersMenuOpen}
              ariaPressed={quickFiltersActiveCount > 0}
              isActive={quickFiltersActiveCount > 0}
              badgeCount={quickFiltersActiveCount}
              onClick={() =>
                setQuickFiltersMenuOpen((value) => {
                  const next = !value;
                  if (next) setActionsMenuOpen(false);
                  return next;
                })
              }
            >
              <Filter size={16} aria-hidden="true" />
            </ToolbarIconButton>
            <QuickFiltersMenu isOpen={quickFiltersMenuOpen} filters={quickFilters} onFiltersChange={setQuickFilters} />
          </div>
          <ToolbarIconButton
            title={UI_TEXT.gridView}
            ariaPressed={viewMode === "grid"}
            isActive={viewMode === "grid"}
            onClick={() => store.getState().setViewMode("grid")}
          >
            <Grid3X3 size={16} aria-hidden="true" />
          </ToolbarIconButton>
          <ToolbarIconButton
            title={UI_TEXT.listView}
            ariaPressed={viewMode === "list"}
            isActive={viewMode === "list"}
            onClick={() => store.getState().setViewMode("list")}
          >
            <List size={16} aria-hidden="true" />
          </ToolbarIconButton>
          {tvBroadcastEnabled && selectedFolder && onTvBroadcastClick ? (
            <ToolbarIconButton
              dataTestId="desktop-tv-broadcast-trigger"
              title={tvBroadcastActive ? UI_TEXT.tvBroadcastStop : UI_TEXT.tvBroadcastStart}
              ariaPressed={tvBroadcastActive}
              isActive={tvBroadcastActive}
              onClick={onTvBroadcastClick}
            >
              <Tv size={16} aria-hidden="true" />
            </ToolbarIconButton>
          ) : null}
          <div className="relative" ref={actionsMenuWrapRef}>
            <ToolbarIconButton
              title={UI_TEXT.albumActions}
              ariaLabel="More actions"
              isActive={actionsMenuOpen}
              onClick={() =>
                setActionsMenuOpen((v) => {
                  const next = !v;
                  if (next) setQuickFiltersMenuOpen(false);
                  return next;
                })
              }
            >
              <MoreVertical size={16} aria-hidden="true" />
            </ToolbarIconButton>
            {actionsMenuOpen ? (
              <DesktopActionsMenu
                onSetMainPaneViewMode={setMainPaneViewMode}
                onOpenImageEditSuggestions={onOpenImageEditSuggestions}
                onAnalyzePhotos={(folderPath, recursive, overrideExisting) =>
                  void pipeline.handleAnalyzePhotos(folderPath, recursive, overrideExisting)
                }
                onCancelAnalysis={pipeline.handleCancelAnalysis}
                onDetectFaces={(folderPath, recursive, overrideExisting, scope) =>
                  void pipeline.handleDetectFaces(folderPath, recursive, overrideExisting, scope)
                }
                onCancelFaceDetection={pipeline.handleCancelFaceDetection}
                onIndexSemantic={(folderPath, recursive, overrideExisting) =>
                  void pipeline.handleIndexSemantic(folderPath, recursive, overrideExisting)
                }
                onCancelSemanticIndex={() => void pipeline.handleCancelSemanticIndex()}
                onCloseMenu={() => setActionsMenuOpen(false)}
                onAnalyzeFolderPathMetadata={(folderPath, recursive) =>
                  void pipeline.handleAnalyzeFolderPathMetadata(folderPath, recursive)
                }
                onCancelPathAnalysis={() => void pipeline.handleCancelPathAnalysis()}
              />
            ) : null}
          </div>
        </div>
      </div>
      {selectedFolder || showFilterCount ? (
        <div className="flex min-w-0 items-center gap-4">
          <div className="min-w-0 flex-1">
            <DesktopFolderAiPipelineStrip
              folderPath={selectedFolder}
              refreshKey={aiPipelineStripRefreshKey}
              imagesCount={mediaImagesCount}
              videosCount={mediaVideosCount}
              onOpenFolderAiSummary={onOpenFolderAiSummary}
              quickFilters={quickFilters}
              setQuickFilters={setQuickFilters}
            />
          </div>
          {showFilterCount ? (
            <span className="shrink-0 self-end text-xs leading-7 text-muted-foreground">
              {`${UI_TEXT.filterSummaryPrefix}: ${filteredCount}/${totalCount}`}
            </span>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
