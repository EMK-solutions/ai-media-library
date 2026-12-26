import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { MediaSwiperViewer } from "@emk/media-viewer";
import {
  DEFAULT_THUMBNAIL_QUICK_FILTERS,
  type ThumbnailQuickFilterState,
} from "@emk/media-metadata-core";
import type { DesktopMediaItemMetadata, TvBroadcastStatus } from "../shared/ipc";
import type { BundleView } from "../shared/pipeline-types";
import { supportsThinkingMode } from "../shared/photo-analysis-prompt";
import { DesktopAppMain } from "./components/DesktopAppMain";
import { DatabaseStartupOverlay } from "./startup/DatabaseStartupOverlay";
import { useDatabaseStartupStatus } from "./startup/database-startup-gate";
import { DesktopProductWelcomeLayer } from "./components/onboarding/desktop-product-welcome-layer";
import { TvBroadcastDialogs } from "./components/tv-broadcast/TvBroadcastDialogs";
import { DesktopAppSidebar } from "./components/DesktopAppSidebar";
import { LibraryDialogs } from "./components/library-profiles/LibraryDialogs";
import { RemoveFolderDialog } from "./components/RemoveFolderDialog";
import { SpeechMenuDownloadHost } from "./components/folder-ai-summary/speech-menu-download-host";
import { DesktopSwiperInfoPanel } from "./components/DesktopSwiperInfoPanel";
import { useAppStoreSideEffects } from "./hooks/use-app-store-side-effects";
import { useDescEmbedBackfill } from "./hooks/use-desc-embed-backfill";
import { useDesktopNavigation } from "./hooks/use-desktop-navigation";
import { useDesktopPipelineHandlers } from "./hooks/use-desktop-pipeline-handlers";
import { useDesktopViewerBridge } from "./hooks/use-desktop-viewer-bridge";
import { useFolderImagesStream } from "./hooks/use-folder-images-stream";
import { useFolderMetadataMerge } from "./hooks/use-folder-metadata-merge";
import { useFolderTreeHandlers } from "./hooks/use-folder-tree-handlers";
import { useLibraryUiActions } from "./hooks/use-library-ui-actions";
import { useMainPaneMenus } from "./hooks/use-main-pane-menus";
import {
  useDesktopFaceServicePolling,
  useDesktopInitialization,
  useDesktopIpcBindings,
  useDesktopSettingsPersistence,
  useDesktopSettingsSyncFromMain,
} from "./hooks/useDesktopIpcBindings";
import { usePipelineQueueBinding } from "./hooks/use-pipeline-queue-binding";
import { useRecentAlbumsPersistence } from "./hooks/use-recent-albums-persistence";
import { useFilteredMediaItems } from "./hooks/use-filtered-media-items";
import { lookupMediaMetadataByItemId } from "./lib/media-metadata-lookup";
import { useAnalysisEta, useFaceDetectionEta, useMetadataProgress, useSemanticIndexEta } from "./hooks/use-eta-tracking";
import { UI_TEXT } from "./lib/ui-text";
import { cn } from "./lib/cn";
import { useDesktopStore, useDesktopStoreApi } from "./stores/desktop-store";
import { createFolderNavigationActions } from "./actions/folder-navigation-actions";
import type { DesktopViewerItem } from "./types/viewer-types";

function collectActiveDuplicateScanBundleIds(
  running: readonly BundleView[],
  queued: readonly BundleView[],
): Set<string> {
  const ids = new Set<string>();
  const collectFrom = (bundles: readonly BundleView[]): void => {
    for (const bundle of bundles) {
      if (bundle.jobs.some((job) => job.pipelineId === "folder-duplicate-scan")) {
        ids.add(bundle.bundleId);
      }
    }
  };
  collectFrom(running);
  collectFrom(queued);
  return ids;
}

export function App(): ReactElement {
  const store = useDesktopStoreApi();

  useDesktopIpcBindings();
  useDesktopSettingsSyncFromMain();
  useDesktopInitialization();
  useDesktopFaceServicePolling();
  useDesktopSettingsPersistence();
  usePipelineQueueBinding();
  const databaseStartupStatus = useDatabaseStartupStatus();
  const libraryUiActions = useLibraryUiActions();
  useEffect(() => {
    void libraryUiActions.loadLibraries();
  }, [libraryUiActions]);

  const libraryRoots = useDesktopStore((s) => s.libraryRoots);
  const sidebarCollapsed = useDesktopStore((s) => s.sidebarCollapsed);
  const expandedFolders = useDesktopStore((s) => s.expandedFolders);
  const selectedFolder = useDesktopStore((s) => s.selectedFolder);
  const childrenByPath = useDesktopStore((s) => s.childrenByPath);
  const folderAnalysisByPath = useDesktopStore((s) => s.folderAnalysisByPath);
  const folderStatusProgressByPath = useDesktopStore((s) => s.folderStatusProgressByPath);
  const isFolderLoading = useDesktopStore((s) => s.isFolderLoading);
  const mediaItems = useDesktopStore((s) => s.mediaItems);
  const mediaMetadataByItemId = useDesktopStore((s) => s.mediaMetadataByItemId);
  const viewMode = useDesktopStore((s) => s.viewMode);
  const hideAdvancedSettings = useDesktopStore((s) => s.hideAdvancedSettings);
  const viewerOpen = useDesktopStore((s) => s.viewerOpen);
  const viewerCurrentIndex = useDesktopStore((s) => s.viewerCurrentIndex);
  const viewerShowInfoPanel = useDesktopStore((s) => s.viewerShowInfoPanel);
  const viewerAutoPlayInitialVideo = useDesktopStore((s) => s.viewerAutoPlayInitialVideo);
  const viewerInitialVideoTimeSec = useDesktopStore((s) => s.viewerInitialVideoTimeSec);
  const aiStatus = useDesktopStore((s) => s.aiStatus);
  const aiJobId = useDesktopStore((s) => s.aiJobId);
  const aiSelectedModel = useDesktopStore((s) => s.aiSelectedModel);
  const aiThinkingEnabled = useDesktopStore((s) => s.aiThinkingEnabled);
  const faceStatus = useDesktopStore((s) => s.faceStatus);
  const faceJobId = useDesktopStore((s) => s.faceJobId);
  const faceDetectionSettings = useDesktopStore((s) => s.faceDetectionSettings);
  const wrongImageRotationDetectionSettings = useDesktopStore(
    (s) => s.wrongImageRotationDetectionSettings,
  );
  const photoAnalysisSettings = useDesktopStore((s) => s.photoAnalysisSettings);
  const folderScanningSettings = useDesktopStore((s) => s.folderScanningSettings);
  const smartAlbumSettings = useDesktopStore((s) => s.smartAlbumSettings);
  const aiImageSearchSettings = useDesktopStore((s) => s.aiImageSearchSettings);
  const mediaViewerSettings = useDesktopStore((s) => s.mediaViewerSettings);
  const tvBroadcastSettings = useDesktopStore((s) => s.tvBroadcastSettings);
  const pathExtractionSettings = useDesktopStore((s) => s.pathExtractionSettings);
  const aiInferencePreferredGpuId = useDesktopStore((s) => s.aiInferencePreferredGpuId);
  const aiInferenceGpuOptions = useDesktopStore((s) => s.aiInferenceGpuOptions);
  const semanticQuery = useDesktopStore((s) => s.semanticQuery);
  const semanticResults = useDesktopStore((s) => s.semanticResults);
  const semanticPanelOpen = useDesktopStore((s) => s.semanticPanelOpen);
  const semanticIndexJobId = useDesktopStore((s) => s.semanticIndexJobId);
  const metadataJobId = useDesktopStore((s) => s.metadataJobId);
  const metadataPanelVisible = useDesktopStore((s) => s.metadataPanelVisible);
  const metadataStatus = useDesktopStore((s) => s.metadataStatus);
  const semanticIndexStatus = useDesktopStore((s) => s.semanticIndexStatus);
  const pathAnalysisStatus = useDesktopStore((s) => s.pathAnalysisStatus);
  const pathAnalysisJobId = useDesktopStore((s) => s.pathAnalysisJobId);
  const lastAiPipelineCompletion = useDesktopStore((s) => s.lastAiPipelineCompletion);

  const [quickFilters, setQuickFilters] = useState<ThumbnailQuickFilterState>(DEFAULT_THUMBNAIL_QUICK_FILTERS);
  const {
    filteredMediaItems,
    displaySemanticResults,
    filteredDisplaySemanticResults,
    filteredSemanticListItems,
    viewerItems,
    imageEditSuggestionItems,
    quickFiltersActiveCount,
  } = useFilteredMediaItems(quickFilters);
  const analysisEta = useAnalysisEta();
  const faceEta = useFaceDetectionEta();
  const metadataProgress = useMetadataProgress();
  const semanticIndexEta = useSemanticIndexEta();

  const [progressPanelCollapsed, setProgressPanelCollapsed] = useState(false);
  const [tvBroadcastStatus, setTvBroadcastStatus] = useState<TvBroadcastStatus>({
    active: false,
    folderPath: null,
    url: null,
    pin: null,
    port: null,
    lanIp: null,
    requirePin: null,
  });
  const [tvBroadcastStartOpen, setTvBroadcastStartOpen] = useState(false);
  const [tvBroadcastStopOpen, setTvBroadcastStopOpen] = useState(false);
  const {
    state: navigation,
    update: updateNavigation,
    actions: navigationActions,
    mainPane,
    setters: navigationSetters,
  } = useDesktopNavigation({ setProgressPanelCollapsed });

  const {
    actionsMenuOpen,
    setActionsMenuOpen,
    quickFiltersMenuOpen,
    setQuickFiltersMenuOpen,
    actionsMenuWrapRef,
    quickFiltersMenuWrapRef,
  } = useMainPaneMenus();

  useEffect(() => {
    return store.subscribe((state, previousState) => {
      if (
        state.pipelineRunning === previousState.pipelineRunning &&
        state.pipelineQueued === previousState.pipelineQueued
      ) {
        return;
      }

      const activeBundleIds = collectActiveDuplicateScanBundleIds(state.pipelineRunning, state.pipelineQueued);
      if (activeBundleIds.size === 0) return;

      const previousActiveBundleIds = collectActiveDuplicateScanBundleIds(
        previousState.pipelineRunning,
        previousState.pipelineQueued,
      );
      const hasNewDuplicateScan = Array.from(activeBundleIds).some(
        (bundleId) => !previousActiveBundleIds.has(bundleId),
      );
      if (hasNewDuplicateScan) {
        setProgressPanelCollapsed(false);
      }
    });
  }, [store]);

  useEffect(() => {
    let cancelled = false;
    void window.desktopApi.getTvBroadcastStatus().then((status) => {
      if (!cancelled) setTvBroadcastStatus(status);
    });
    const unsubscribe = window.desktopApi.onTvBroadcastStatusChanged((status) => {
      setTvBroadcastStatus(status);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const {
    descEmbedBackfill,
    setDescEmbedBackfill,
    handleIndexDescEmbeddings,
    handleCancelDescEmbedBackfill,
  } = useDescEmbedBackfill(setProgressPanelCollapsed);

  const descEmbedHandlers = useMemo(
    () => ({ handleIndexDescEmbeddings, handleCancelDescEmbedBackfill }),
    [handleIndexDescEmbeddings, handleCancelDescEmbedBackfill],
  );

  const activeFolderRequestIdRef = useRef<string | null>(null);
  const lastCompletedFolderRequestIdRef = useRef<string | null>(null);
  const { mergeMetadataForPaths, refreshMetadataByPath } = useFolderMetadataMerge(
    activeFolderRequestIdRef,
    lastCompletedFolderRequestIdRef,
    store,
  );
  const { folderLoadProgress, setFolderLoadProgress } = useFolderImagesStream(
    store,
    mergeMetadataForPaths,
    activeFolderRequestIdRef,
    lastCompletedFolderRequestIdRef,
    navigationSetters.setMainPaneViewMode,
  );

  const folderTree = useFolderTreeHandlers({
    store,
    expandedFolders,
    activeFolderRequestIdRef,
    lastCompletedFolderRequestIdRef,
    setFolderLoadProgress,
    setMainPaneViewMode: navigationSetters.setMainPaneViewMode,
  });
  const folderNavigation = useMemo(
    () =>
      createFolderNavigationActions({
        update: updateNavigation,
        folderTree,
        checkDuplicateFiles: mainPane.checkDuplicateFiles,
      }),
    [updateNavigation, folderTree, mainPane],
  );

  const pipeline = useDesktopPipelineHandlers({
    store,
    selectedFolder,
    photoAnalysisSettings,
    aiSelectedModel,
    aiThinkingEnabled,
    aiJobId,
    faceDetectionSettings,
    faceJobId,
    metadataJobId,
    semanticQuery,
    semanticResults,
    semanticIndexJobId,
    quickFilters,
    descEmbedHandlers,
    setProgressPanelCollapsed,
  });

  const { openFolderViewerById, openFacePhotoInViewer } = useDesktopViewerBridge({
    store,
    mediaItems,
    refreshMetadataByPath,
  });

  const semanticModeActive = semanticResults.length > 0;
  const mediaImagesCount = useMemo(
    () => mediaItems.filter((item) => item.mediaType !== "video").length,
    [mediaItems],
  );
  const mediaVideosCount = useMemo(
    () => mediaItems.filter((item) => item.mediaType === "video").length,
    [mediaItems],
  );

  const prevSemanticModeActiveRef = useRef<boolean | null>(null);
  useEffect(() => {
    const prev = prevSemanticModeActiveRef.current;
    prevSemanticModeActiveRef.current = semanticModeActive;
    if (prev === null) {
      return;
    }
    if (prev !== semanticModeActive) {
      setQuickFilters(DEFAULT_THUMBNAIL_QUICK_FILTERS);
    }
  }, [semanticModeActive]);
  const selectedFolderLabel = useMemo(() => selectedFolder ?? UI_TEXT.noFolder, [selectedFolder]);
  const selectedModelSupportsThinking = useMemo(() => supportsThinkingMode(aiSelectedModel), [aiSelectedModel]);

  const aiPipelineStripRefreshKey = useMemo(
    () =>
      [
        selectedFolder ?? "",
        aiStatus,
        faceStatus,
        semanticIndexStatus,
        metadataStatus,
        metadataJobId ?? "",
        pathAnalysisStatus,
        pathAnalysisJobId ?? "",
        lastAiPipelineCompletion?.jobId ?? "",
        lastAiPipelineCompletion?.completedAt ?? "",
      ].join("|"),
    [
      selectedFolder,
      aiStatus,
      faceStatus,
      semanticIndexStatus,
      metadataStatus,
      metadataJobId,
      pathAnalysisStatus,
      pathAnalysisJobId,
      lastAiPipelineCompletion,
    ],
  );

  useAppStoreSideEffects({
    store,
    photoAnalysisSettingsModel: photoAnalysisSettings.model,
    metadataPanelVisible,
    setProgressPanelCollapsed,
    selectedModelSupportsThinking,
    aiThinkingEnabled,
  });

  useRecentAlbumsPersistence(store);

  const renderViewerInfoPanel = (item: DesktopViewerItem): ReactElement => {
    const metadata = lookupMediaMetadataByItemId<DesktopMediaItemMetadata>(item.sourcePath, mediaMetadataByItemId);
    return (
      <DesktopSwiperInfoPanel item={item} metadata={metadata} onRefreshMetadata={refreshMetadataByPath} />
    );
  };

  const { primarySection, documentsSubSection, insightsSubSection, insightsHubOpen } = navigation;
  const isInvoicesReceiptsWorkspaceOpen = documentsSubSection === "invoices-receipts";
  const isAlbumsSectionOpen = primarySection === "albums";

  return (
    <div
      className={cn(
        "grid h-screen",
        sidebarCollapsed ? "grid-cols-[84px_1fr]" : "grid-cols-[320px_1fr]",
      )}
    >
      <DesktopAppSidebar
        store={store}
        sidebarCollapsed={sidebarCollapsed}
        primarySidebarSection={primarySection}
        insightsSubSection={insightsSubSection}
        documentsSubSection={documentsSubSection}
        expandedSidebarSection={navigation.expandedSidebarSection}
        onSectionToggle={navigationActions.toggleSidebarSection}
        libraryRoots={libraryRoots}
        selectedFolder={selectedFolder}
        expandedFolders={expandedFolders}
        childrenByPath={childrenByPath}
        folderAnalysisByPath={folderAnalysisByPath}
        folderStatusProgressByPath={folderStatusProgressByPath}
        pipeline={pipeline}
        onCreateAlbum={navigationActions.openAlbumCreation}
        onAlbumSelected={navigationActions.openAlbum}
        onSmartAlbumSelected={navigationActions.openSmartAlbum}
        onShowAlbumList={navigationActions.openAlbumList}
        onOpenInsightsDuplicateFiles={() => void navigationActions.openDuplicateFiles()}
        onOpenInsightsFolderAnalysis={navigationActions.openFolderAnalysisStatus}
        onOpenInsightsWronglyRotatedImages={navigationActions.openWronglyRotatedImages}
        onOpenInvoicesReceipts={navigationActions.openInvoicesReceipts}
        onOpenSettings={navigationActions.openSettings}
        insightsDuplicateFilesActive={insightsSubSection === "duplicate-files"}
        insightsFolderAnalysisActive={insightsSubSection === "folder-analysis-status"}
        insightsWronglyRotatedImagesActive={insightsSubSection === "wrongly-rotated-images"}
        invoicesReceiptsActive={isInvoicesReceiptsWorkspaceOpen}
        sidebarHighlightedSmartAlbumKind={
          isAlbumsSectionOpen && navigation.albumWorkspaceMode === "smart" ? navigation.smartAlbumRootKind : null
        }
        folderTree={{
          ...folderTree,
          handleSelectFolder: folderNavigation.openFolder,
          handleOpenFolderAiSummary: folderNavigation.openDashboardFromTree,
          handleCheckDuplicateFiles: (folderPath, recursive) =>
            void folderNavigation.findDuplicatesFromTree(folderPath, recursive),
        }}
      />

      <DesktopAppMain
        store={store}
        isInvoicesReceiptsWorkspaceOpen={isInvoicesReceiptsWorkspaceOpen}
        isPeopleSectionOpen={primarySection === "people"}
        isAlbumsSectionOpen={isAlbumsSectionOpen}
        mainPaneViewMode={navigation.mainPaneViewMode}
        isInsightsDuplicateFilesHubOpen={insightsHubOpen && insightsSubSection === "duplicate-files"}
        isInsightsFolderAnalysisHubOpen={insightsHubOpen && insightsSubSection === "folder-analysis-status"}
        isInsightsWronglyRotatedHubOpen={insightsHubOpen && insightsSubSection === "wrongly-rotated-images"}
        libraryRoots={libraryRoots}
        onCheckDuplicateFilesFromInsightsHub={(folderPath) =>
          void mainPane.checkDuplicateFiles({ folderPath, recursive: true, fromInsights: true })
        }
        onOpenFolderAiSummaryFromInsightsHub={mainPane.openInsightsDashboard}
        onOpenWronglyRotatedFromInsightsHub={(folderPath) =>
          mainPane.openRotationReview({ folderPath, includeSubfolders: true, fromInsights: true })
        }
        albumWorkspaceMode={navigation.albumWorkspaceMode}
        setAlbumWorkspaceMode={navigationSetters.setAlbumWorkspaceMode}
        smartAlbumRootKind={navigation.smartAlbumRootKind}
        yearAreaSubView={navigation.yearAreaSubView}
        onYearAreaSubViewChange={navigationSetters.setYearAreaSubView}
        albumSearchControlsOpen={navigation.albumSearchControlsOpen}
        setAlbumSearchControlsOpen={navigationSetters.setAlbumSearchControlsOpen}
        isSettingsSectionOpen={primarySection === "settings"}
        openFacePhotoInViewer={openFacePhotoInViewer}
        faceDetectionSettings={faceDetectionSettings}
        wrongImageRotationDetectionSettings={wrongImageRotationDetectionSettings}
        photoAnalysisSettings={photoAnalysisSettings}
        folderScanningSettings={folderScanningSettings}
        smartAlbumSettings={smartAlbumSettings}
        aiImageSearchSettings={aiImageSearchSettings}
        hideAdvancedSettings={hideAdvancedSettings}
        mediaViewerSettings={mediaViewerSettings}
        tvBroadcastSettings={tvBroadcastSettings}
        pathExtractionSettings={pathExtractionSettings}
        aiInferencePreferredGpuId={aiInferencePreferredGpuId}
        aiInferenceGpuOptions={aiInferenceGpuOptions}
        selectedFolderLabel={selectedFolderLabel}
        quickFiltersActiveCount={quickFiltersActiveCount}
        mediaItemsLength={mediaItems.length}
        mediaImagesCount={mediaImagesCount}
        mediaVideosCount={mediaVideosCount}
        filteredMediaItemsLength={filteredMediaItems.length}
        semanticModeActive={semanticModeActive}
        displaySemanticResultsCount={displaySemanticResults.length}
        filteredDisplaySemanticResultsCount={filteredDisplaySemanticResults.length}
        selectedFolder={selectedFolder}
        aiPipelineStripRefreshKey={aiPipelineStripRefreshKey}
        semanticPanelOpen={semanticPanelOpen}
        quickFiltersMenuOpen={quickFiltersMenuOpen}
        setQuickFiltersMenuOpen={setQuickFiltersMenuOpen}
        quickFiltersMenuWrapRef={quickFiltersMenuWrapRef}
        quickFilters={quickFilters}
        setQuickFilters={setQuickFilters}
        viewMode={viewMode}
        actionsMenuOpen={actionsMenuOpen}
        setActionsMenuOpen={setActionsMenuOpen}
        actionsMenuWrapRef={actionsMenuWrapRef}
        setMainPaneViewMode={navigationSetters.setMainPaneViewMode}
        rotationReviewScope={navigation.rotationReviewScope}
        setRotationReviewScope={navigationSetters.setRotationReviewScope}
        onOpenRotationReview={(folderPath, includeSubfolders) =>
          mainPane.openRotationReview({ folderPath, includeSubfolders, fromInsights: false })
        }
        onOpenImageEditSuggestions={mainPane.openImageEditSuggestions}
        onCloseSpecialMainPaneView={mainPane.closeMainPaneView}
        pipeline={pipeline}
        handleOpenFolderAiSummary={folderNavigation.openFolderDashboard}
        folderAiSummaryPathOverride={navigation.folderAiSummaryPathOverride}
        onFolderAiSummaryClosed={mainPane.closeDashboard}
        imageEditSuggestionItems={imageEditSuggestionItems}
        isFolderLoading={isFolderLoading}
        folderLoadProgress={folderLoadProgress}
        filteredMediaItems={filteredMediaItems}
        semanticResults={semanticResults}
        displaySemanticResults={displaySemanticResults}
        filteredDisplaySemanticResults={filteredDisplaySemanticResults}
        filteredSemanticListItems={filteredSemanticListItems}
        openFolderViewerById={openFolderViewerById}
        progressPanelCollapsed={progressPanelCollapsed}
        setProgressPanelCollapsed={setProgressPanelCollapsed}
        analysisEta={analysisEta}
        faceEta={faceEta}
        metadataProgress={metadataProgress}
        semanticIndexEta={semanticIndexEta}
        descEmbedBackfill={descEmbedBackfill}
        setDescEmbedBackfill={setDescEmbedBackfill}
        similarImagesSession={navigation.similarImagesSession}
        similarImagesPage={navigation.similarImagesPage}
        onSimilarImagesPageChange={navigationSetters.setSimilarImagesPage}
        onCloseSimilarImages={mainPane.closeSimilarImages}
        onSimilarImagesMinSimilarityChange={mainPane.changeSimilarImagesMinSimilarity}
        onFindSimilar={mainPane.findSimilarImages}
        duplicateFilesSession={navigation.duplicateFilesSession}
        duplicateFilesPage={navigation.duplicateFilesPage}
        onDuplicateFilesPageChange={navigationSetters.setDuplicateFilesPage}
        onCloseDuplicateFiles={mainPane.closeDuplicateFiles}
        onDuplicateFilesDeletedMediaItems={mainPane.removeDeletedDuplicates}
        tvBroadcastEnabled={tvBroadcastSettings.enabled}
        tvBroadcastActive={tvBroadcastStatus.active}
        onTvBroadcastClick={() => {
          if (tvBroadcastStatus.active) {
            setTvBroadcastStopOpen(true);
            return;
          }
          setTvBroadcastStartOpen(true);
        }}
      />

      <TvBroadcastDialogs
        selectedFolder={selectedFolder}
        port={tvBroadcastSettings.port}
        requirePin={tvBroadcastSettings.requirePin}
        status={tvBroadcastStatus}
        onStatusChange={setTvBroadcastStatus}
        startOpen={tvBroadcastStartOpen}
        stopOpen={tvBroadcastStopOpen}
        onCloseStart={() => setTvBroadcastStartOpen(false)}
        onCloseStop={() => setTvBroadcastStopOpen(false)}
      />

      <MediaSwiperViewer
        isOpen={viewerOpen}
        items={viewerItems}
        currentIndex={viewerCurrentIndex}
        onIndexChange={(index) => store.getState().setViewerCurrentIndex(index)}
        onClose={() => store.getState().closeViewer()}
        renderInfoPanel={renderViewerInfoPanel}
        infoPanelOpen={viewerShowInfoPanel}
        onInfoPanelOpenChange={(open) => store.getState().setViewerShowInfoPanel(open)}
        autoPlayInitialVideo={viewerAutoPlayInitialVideo && mediaViewerSettings.autoPlayVideoOnOpen}
        initialVideoTimeSec={viewerInitialVideoTimeSec}
        autoPlayVideoOnSelection={mediaViewerSettings.autoPlayVideoOnOpen}
        skipVideosInSlideshow={mediaViewerSettings.skipVideosInSlideshow}
      />

      {/* The welcome slides lie above the failed library and would take its keyboard focus. */}
      {databaseStartupStatus.stage === "failed" ? null : <DesktopProductWelcomeLayer />}
      <RemoveFolderDialog />
      <SpeechMenuDownloadHost />
      {/* After it, so that "Add this folder afterwards" lies above a running deletion. */}
      <LibraryDialogs onChooseFolder={() => void folderTree.handleAddLibrary()} />
      <DatabaseStartupOverlay status={databaseStartupStatus} />
    </div>
  );
}
