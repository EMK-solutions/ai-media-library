import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { SmartAlbumYearAreaSubView } from "@emk/shared-contracts";
import { createMainPaneActions, type MainPaneActions } from "../actions/main-pane-actions";
import { createNavigationActions, type NavigationActions } from "../actions/navigation-actions";
import { applyDuplicateScanResult, endDuplicateScan } from "../lib/navigation-main-pane";
import {
  INITIAL_NAVIGATION_STATE,
  unfoldActiveSidebarSection,
  withNavigationField,
} from "../lib/navigation-state";
import { useDesktopStore, useDesktopStoreApi } from "../stores/desktop-store";
import type { AlbumWorkspaceMode, MainPaneViewMode, RotationReviewScope } from "../types/app-types";
import type { DesktopNavigationState, UpdateNavigation } from "../types/navigation-types";
import { useFolderDuplicateScanLifecycle } from "./use-folder-duplicate-scan-completion";

export interface NavigationSetters {
  setMainPaneViewMode: Dispatch<SetStateAction<MainPaneViewMode>>;
  setRotationReviewScope: Dispatch<SetStateAction<RotationReviewScope | null>>;
  setAlbumWorkspaceMode: Dispatch<SetStateAction<AlbumWorkspaceMode>>;
  setAlbumSearchControlsOpen: Dispatch<SetStateAction<boolean>>;
  setYearAreaSubView: Dispatch<SetStateAction<SmartAlbumYearAreaSubView>>;
  setSimilarImagesPage: Dispatch<SetStateAction<number>>;
  setDuplicateFilesPage: Dispatch<SetStateAction<number>>;
}

export interface DesktopNavigation {
  state: DesktopNavigationState;
  update: UpdateNavigation;
  actions: NavigationActions;
  mainPane: MainPaneActions;
  setters: NavigationSetters;
}

function createNavigationSetters(update: UpdateNavigation): NavigationSetters {
  const setterOf =
    <K extends keyof DesktopNavigationState>(key: K): Dispatch<SetStateAction<DesktopNavigationState[K]>> =>
    (next) =>
      update((state) => withNavigationField(state, key, next));
  return {
    setMainPaneViewMode: setterOf("mainPaneViewMode"),
    setRotationReviewScope: setterOf("rotationReviewScope"),
    setAlbumWorkspaceMode: setterOf("albumWorkspaceMode"),
    setAlbumSearchControlsOpen: setterOf("albumSearchControlsOpen"),
    setYearAreaSubView: setterOf("yearAreaSubView"),
    setSimilarImagesPage: setterOf("similarImagesPage"),
    setDuplicateFilesPage: setterOf("duplicateFilesPage"),
  };
}

/**
 * Owns which view is open. Everything but `state` keeps its identity between renders: effects
 * depend on the setters, and the folder stream loses waiting photo batches when it subscribes again.
 */
export function useDesktopNavigation({
  setProgressPanelCollapsed,
}: {
  /** Must be stable, like a `useState` setter. */
  setProgressPanelCollapsed: (collapsed: boolean) => void;
}): DesktopNavigation {
  const store = useDesktopStoreApi();
  const sidebarCollapsed = useDesktopStore((s) => s.sidebarCollapsed);
  const [state, update] = useState<DesktopNavigationState>(INITIAL_NAVIGATION_STATE);

  const { actions, mainPane, setters } = useMemo(() => {
    const mainPane = createMainPaneActions({
      update,
      onDuplicateScanStarted: () => setProgressPanelCollapsed(false),
    });
    return {
      actions: createNavigationActions({ store, update, mainPane }),
      mainPane,
      setters: createNavigationSetters(update),
    };
  }, [store, setProgressPanelCollapsed]);

  /** The unfolded section stays as it was while the sidebar is collapsed, so show the open page again. */
  const wasSidebarCollapsedRef = useRef(sidebarCollapsed);
  useEffect(() => {
    if (wasSidebarCollapsedRef.current && !sidebarCollapsed) update(unfoldActiveSidebarSection);
    wasSidebarCollapsedRef.current = sidebarCollapsed;
  }, [sidebarCollapsed]);

  useFolderDuplicateScanLifecycle({
    onSucceeded: (job) => update((current) => applyDuplicateScanResult(current, job)),
    onEndedWithoutResult: (job) => update((current) => endDuplicateScan(current, job)),
  });

  return { state, update, actions, mainPane, setters };
}
