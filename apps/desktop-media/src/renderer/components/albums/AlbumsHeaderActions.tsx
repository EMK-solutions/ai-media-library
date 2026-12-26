import type { Dispatch, ReactElement, RefObject, SetStateAction } from "react";
import { Filter, Grid3X3, List, Plus, RefreshCw, Search, Shuffle } from "lucide-react";
import type { ThumbnailQuickFilterState } from "@emk/media-metadata-core";
import type { SmartAlbumRootKind } from "@emk/shared-contracts";
import type { DesktopStore } from "../../stores/desktop-store";
import { QuickFiltersMenu } from "../QuickFiltersMenu";
import { ToolbarIconButton } from "../ToolbarIconButton";
import { buttonClass } from "../ui/button-class";
import { CloseViewButton } from "../ui/close-view-button";
import { PageActions } from "../ui/page-actions";

export type ActiveSmartAlbumKind = "place" | "best-of-year" | "best-of-person-people" | "best-of-people-group";

export interface SmartAlbumActionsProps {
  activeSmartAlbumKind: ActiveSmartAlbumKind | null;
  smartAlbumRootKind: SmartAlbumRootKind;
  smartFiltersOpen: boolean;
  smartFiltersActiveCount: number;
  onSmartFiltersOpenChange: (open: boolean) => void;
  randomizeEnabled: boolean;
  onRandomizeEnabledChange: (enabled: boolean) => void;
  onRandomizeRefresh: () => void;
}

/** Bar of a smart album. "AI countries" has no filters, and only the "Best of" albums have an order to randomize. */
export function SmartAlbumActions({
  activeSmartAlbumKind,
  smartAlbumRootKind,
  smartFiltersOpen,
  smartFiltersActiveCount,
  onSmartFiltersOpenChange,
  randomizeEnabled,
  onRandomizeEnabledChange,
  onRandomizeRefresh,
}: SmartAlbumActionsProps): ReactElement | null {
  if (smartAlbumRootKind === "ai-countries") return null;
  return (
    <PageActions>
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
      {activeSmartAlbumKind === smartAlbumRootKind ? (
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
    </PageActions>
  );
}

export interface AlbumDetailActionsProps {
  store: DesktopStore;
  viewMode: "grid" | "list";
  albumQuickFiltersOpen: boolean;
  onAlbumQuickFiltersOpenChange: (open: boolean) => void;
  albumQuickFiltersActiveCount: number;
  albumQuickFilters: ThumbnailQuickFilterState;
  onAlbumQuickFiltersChange: Dispatch<SetStateAction<ThumbnailQuickFilterState>>;
  quickFiltersMenuWrapRef: RefObject<HTMLDivElement | null>;
  onBackToList: () => void;
}

/** Bar of one open album. */
export function AlbumDetailActions({
  store,
  viewMode,
  albumQuickFiltersOpen,
  onAlbumQuickFiltersOpenChange,
  albumQuickFiltersActiveCount,
  albumQuickFilters,
  onAlbumQuickFiltersChange,
  quickFiltersMenuWrapRef,
  onBackToList,
}: AlbumDetailActionsProps): ReactElement {
  return (
    <PageActions>
      <div className="relative" ref={quickFiltersMenuWrapRef}>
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
        />
      </div>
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
      <CloseViewButton label="Back to albums" onClick={onBackToList} />
    </PageActions>
  );
}

export interface AlbumListActionsProps {
  searchControlsOpen: boolean;
  onSearchControlsOpenChange: (open: boolean) => void;
  albumListSearchFiltersActiveCount: number;
  onOpenCreate: () => void;
}

/** Bar of the list of albums. */
export function AlbumListActions({
  searchControlsOpen,
  onSearchControlsOpenChange,
  albumListSearchFiltersActiveCount,
  onOpenCreate,
}: AlbumListActionsProps): ReactElement {
  return (
    <PageActions>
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
      <ToolbarIconButton title="Create album" onClick={onOpenCreate}>
        <Plus size={16} aria-hidden="true" />
      </ToolbarIconButton>
    </PageActions>
  );
}
