import { type Dispatch, type ReactElement, type RefObject, type SetStateAction } from "react";
import { ArrowLeft, Filter, Grid3X3, List, Plus, RefreshCw, Search, Shuffle, Undo2 } from "lucide-react";
import type { ThumbnailQuickFilterState } from "@emk/media-metadata-core";
import type { SmartAlbumRootKind } from "@emk/shared-contracts";
import type { DesktopStore } from "../stores/desktop-store";
import { Input } from "./ui/input";
import { QuickFiltersMenu } from "./QuickFiltersMenu";
import { ToolbarIconButton } from "./ToolbarIconButton";
import { buttonClass } from "./ui/button-class";
import { PageHeader } from "./ui/page-header";

const HEADER_ROW_CLASS = "flex min-w-0 items-start gap-2 border-b border-border bg-background px-4 py-2";

export function DesktopAlbumsWorkspaceHeader({
  showingSmart,
  showingDetail,
  showingCreate,
  activeSmartTitle,
  selectedAlbumTitle,
  activeSmartAlbumKind,
  smartAlbumRootKind,
  smartFiltersOpen,
  smartFiltersActiveCount,
  onSmartFiltersOpenChange,
  randomizeEnabled,
  onRandomizeEnabledChange,
  onRandomizeRefresh,
  onBackToSmartRoot,
  onBackToList,
  onModeChange,
  newTitle,
  onNewTitleChange,
  onCreate,
  searchControlsOpen,
  onSearchControlsOpenChange,
  albumListSearchFiltersActiveCount,
  store,
  viewMode,
  albumQuickFiltersOpen,
  onAlbumQuickFiltersOpenChange,
  albumQuickFiltersActiveCount,
  albumQuickFilters,
  onAlbumQuickFiltersChange,
  quickFiltersMenuWrapRef,
  /** When true (album list mode), search is hidden and the new-album field is shown inline in the header. */
  inlineAlbumCreateInListHeader = false,
}: {
  showingSmart: boolean;
  showingDetail: boolean;
  showingCreate: boolean;
  activeSmartTitle: string;
  selectedAlbumTitle: string | null;
  activeSmartAlbumKind: "place" | "best-of-year" | "best-of-person-people" | "best-of-people-group" | null;
  smartAlbumRootKind: SmartAlbumRootKind;
  smartFiltersOpen: boolean;
  smartFiltersActiveCount: number;
  onSmartFiltersOpenChange: (open: boolean) => void;
  randomizeEnabled: boolean;
  onRandomizeEnabledChange: (enabled: boolean) => void;
  onRandomizeRefresh: () => void;
  onBackToSmartRoot: () => void;
  onBackToList: () => void;
  onModeChange: (mode: "list" | "create" | "detail" | "smart") => void;
  newTitle: string;
  onNewTitleChange: (value: string) => void;
  onCreate: () => void;
  searchControlsOpen: boolean;
  onSearchControlsOpenChange: (open: boolean) => void;
  albumListSearchFiltersActiveCount: number;
  store: DesktopStore;
  viewMode: "grid" | "list";
  albumQuickFiltersOpen: boolean;
  onAlbumQuickFiltersOpenChange: (open: boolean) => void;
  albumQuickFiltersActiveCount: number;
  albumQuickFilters: ThumbnailQuickFilterState;
  onAlbumQuickFiltersChange: Dispatch<SetStateAction<ThumbnailQuickFilterState>>;
  quickFiltersMenuWrapRef: RefObject<HTMLDivElement | null>;
  inlineAlbumCreateInListHeader?: boolean;
}): ReactElement {
  if (showingSmart) {
    return (
      <div className={HEADER_ROW_CLASS}>
        {activeSmartAlbumKind === "place" || activeSmartAlbumKind === "best-of-year" ? (
          <ToolbarIconButton title="Back to smart albums" onClick={onBackToSmartRoot}>
            <ArrowLeft size={16} aria-hidden="true" />
          </ToolbarIconButton>
        ) : null}
        <PageHeader
          className="min-w-0 flex-1"
          title={activeSmartTitle}
          description={
            activeSmartAlbumKind
              ? "Dynamic album generated from library metadata."
              : "Smart albums generated from dates, places, ratings, and AI metadata."
          }
          actions={
            smartAlbumRootKind === "best-of-year" ||
            smartAlbumRootKind === "best-of-person-people" ||
            smartAlbumRootKind === "best-of-people-group" ||
            smartAlbumRootKind === "country-area-city" ||
            smartAlbumRootKind === "country-year-area" ? (
              <>
                <ToolbarIconButton
                  title={smartFiltersOpen ? "Hide filters" : "Show filters"}
                  ariaExpanded={smartFiltersOpen}
                  ariaPressed={smartFiltersActiveCount > 0}
                  isActive={smartFiltersOpen || smartFiltersActiveCount > 0}
                  badgeCount={smartFiltersActiveCount}
                  onClick={() => onSmartFiltersOpenChange(!smartFiltersOpen)}
                >
                  <Filter size={16} aria-hidden="true" />
                </ToolbarIconButton>
                {(smartAlbumRootKind === "best-of-year" && activeSmartAlbumKind === "best-of-year") ||
                (smartAlbumRootKind === "best-of-people-group" &&
                  activeSmartAlbumKind === "best-of-people-group") ||
                (smartAlbumRootKind === "best-of-person-people" &&
                  activeSmartAlbumKind === "best-of-person-people") ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onRandomizeEnabledChange(!randomizeEnabled)}
                      className={buttonClass({ selected: randomizeEnabled })}
                      aria-pressed={randomizeEnabled}
                    >
                      <Shuffle size={16} aria-hidden="true" />
                      Randomize
                    </button>
                    <button
                      type="button"
                      onClick={onRandomizeRefresh}
                      className={buttonClass({ variant: "ghost", size: "icon" })}
                      aria-label="Refresh randomized order"
                      title="Refresh randomized order"
                      disabled={!randomizeEnabled}
                    >
                      <RefreshCw size={16} aria-hidden="true" />
                    </button>
                  </>
                ) : null}
              </>
            ) : null
          }
        />
      </div>
    );
  }

  if (showingDetail && selectedAlbumTitle) {
    return (
      <div className={HEADER_ROW_CLASS}>
        <ToolbarIconButton title="Back to albums" onClick={onBackToList}>
          <ArrowLeft size={16} aria-hidden="true" />
        </ToolbarIconButton>
        <PageHeader
          className="min-w-0 flex-1"
          title={selectedAlbumTitle}
          actions={
            <div className="relative flex gap-1" ref={quickFiltersMenuWrapRef}>
              <ToolbarIconButton
                title={albumQuickFiltersOpen ? "Close filters" : "Open filters"}
                ariaExpanded={albumQuickFiltersOpen}
                ariaPressed={albumQuickFiltersActiveCount > 0}
                isActive={albumQuickFiltersActiveCount > 0}
                badgeCount={albumQuickFiltersActiveCount}
                onClick={() => onAlbumQuickFiltersOpenChange(!albumQuickFiltersOpen)}
              >
                <Filter size={16} aria-hidden="true" />
              </ToolbarIconButton>
              <QuickFiltersMenu
                isOpen={albumQuickFiltersOpen}
                filters={albumQuickFilters}
                onFiltersChange={onAlbumQuickFiltersChange}
                placementClassName="fixed right-4 top-12 max-h-[calc(100vh-4rem)] overflow-auto"
              />
              <ToolbarIconButton
                title="Grid view"
                ariaPressed={viewMode === "grid"}
                isActive={viewMode === "grid"}
                onClick={() => store.getState().setViewMode("grid")}
              >
                <Grid3X3 size={16} aria-hidden="true" />
              </ToolbarIconButton>
              <ToolbarIconButton
                title="List view"
                ariaPressed={viewMode === "list"}
                isActive={viewMode === "list"}
                onClick={() => store.getState().setViewMode("list")}
              >
                <List size={16} aria-hidden="true" />
              </ToolbarIconButton>
            </div>
          }
        />
      </div>
    );
  }

  const createForm = (
    <>
      <Input
        value={newTitle}
        onChange={(event) => onNewTitleChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") onCreate();
        }}
        placeholder="New album title"
        className="h-8 min-w-0 flex-1"
      />
      <button type="button" onClick={onCreate} className={buttonClass({ variant: "primary" })}>
        Create
      </button>
    </>
  );

  if (showingCreate) {
    return (
      <div className="space-y-2 border-b border-border px-4 py-2">
        <PageHeader title="Albums" className="min-h-8 justify-center" />
        <div className="flex max-w-xl items-center gap-2">
          <ToolbarIconButton title="Back to albums" onClick={() => onModeChange("list")}>
            <Undo2 size={16} aria-hidden="true" />
          </ToolbarIconButton>
          {createForm}
        </div>
      </div>
    );
  }

  if (inlineAlbumCreateInListHeader) {
    return (
      <div className={HEADER_ROW_CLASS}>
        <PageHeader title="Albums" className="min-h-8 justify-center" />
        <div className="ml-auto flex w-full max-w-md items-center gap-2">{createForm}</div>
      </div>
    );
  }

  return (
    <div className={HEADER_ROW_CLASS}>
      <PageHeader
        className="min-w-0 flex-1"
        title="Albums"
        actions={
          <>
            <ToolbarIconButton
              title={searchControlsOpen ? "Hide album search" : "Show album search"}
              ariaExpanded={searchControlsOpen}
              ariaPressed={albumListSearchFiltersActiveCount > 0}
              isActive={searchControlsOpen || albumListSearchFiltersActiveCount > 0}
              badgeCount={albumListSearchFiltersActiveCount}
              onClick={() => onSearchControlsOpenChange(!searchControlsOpen)}
            >
              <Search size={16} aria-hidden="true" />
            </ToolbarIconButton>
            <ToolbarIconButton
              title="Create album"
              onClick={() => {
                store.getState().selectAlbum(null);
                onModeChange("create");
              }}
            >
              <Plus size={16} aria-hidden="true" />
            </ToolbarIconButton>
          </>
        }
      />
    </div>
  );
}
