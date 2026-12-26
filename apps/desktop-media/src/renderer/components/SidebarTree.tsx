import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, MoreVertical } from "lucide-react";
import { folderWorkStatus, type FolderStatusProgress } from "../../shared/folder-status";
import type { FolderAnalysisStatus, FolderNode } from "../../shared/ipc";
import { FolderStatusMark } from "./FolderStatusMark";
import { SidebarTreeFolderMenu } from "./SidebarTreeFolderMenu";
import { buttonClass } from "./ui/button-class";
import { cn } from "../lib/cn";
import { isDialogOpen } from "../hooks/use-dialog-focus";
import { folderStatusLines } from "../lib/folder-status-text";
import { libraryRootLabels } from "../lib/library-root-labels";
import { menuContainer } from "../lib/menu-container";
import { useDesktopStore } from "../stores/desktop-store";
import type { FaceDetectionRunScope } from "../lib/face-detection-run-scope";

let _openMenuPath: string | null = null;
let _openMenuAnchor: { x: number; y: number } | null = null;
const _openMenuListeners = new Set<() => void>();

function setOpenMenu(path: string | null, anchor: { x: number; y: number } | null): void {
  if (_openMenuPath === path && _openMenuAnchor?.x === anchor?.x && _openMenuAnchor?.y === anchor?.y) return;
  _openMenuPath = path;
  _openMenuAnchor = anchor;
  for (const fn of _openMenuListeners) fn();
}

function subscribeOpenMenu(listener: () => void): () => void {
  _openMenuListeners.add(listener);
  return () => { _openMenuListeners.delete(listener); };
}

function isEventInsideTreeMenu(target: Node): boolean {
  const el = target instanceof Element ? target : null;
  if (!el?.closest) return false;
  // A confirm dialog opened from the menu is portaled outside it. Clicks there must not close the menu.
  // The sheet that holds the panel in a narrow window is a dialog too, and a press beside the menu in it does.
  return el.closest("[data-sidebar-tree-menu], [role='dialog']:not([data-sidebar='sidebar'])") !== null;
}

function useIsMenuOpen(folderPath: string): boolean {
  const getSnapshot = useCallback(() => _openMenuPath === folderPath, [folderPath]);
  return useSyncExternalStore(subscribeOpenMenu, getSnapshot);
}

function useMenuAnchor(): { x: number; y: number } | null {
  const getSnapshot = useCallback(() => _openMenuAnchor, []);
  return useSyncExternalStore(subscribeOpenMenu, getSnapshot);
}

interface SidebarTreeProps {
  roots: string[];
  selectedFolder: string | null;
  expanded: Set<string>;
  childrenByPath: Record<string, FolderNode[]>;
  folderAnalysisByPath: Record<string, FolderAnalysisStatus>;
  folderStatusProgressByPath: Record<string, FolderStatusProgress>;
  onToggleExpand: (folderPath: string) => void;
  onSelectFolder: (folderPath: string) => void;
  onRemoveLibrary: (rootPath: string) => void;
  onScanForFileChanges: (folderPath: string, recursive: boolean) => void;
  onCancelMetadataScan: () => void;
  onAnalyzePhotos: (folderPath: string, recursive: boolean, overrideExisting: boolean) => void;
  onCancelAnalysis: () => void;
  onDetectFaces: (
    folderPath: string,
    recursive: boolean,
    overrideExisting: boolean,
    scope?: FaceDetectionRunScope,
  ) => void;
  onCancelFaceDetection: () => void;
  onIndexSemantic: (folderPath: string, recursive: boolean, overrideExisting: boolean) => void;
  onCancelSemanticIndex: () => void;
  onOpenFolderAiSummary: (folderPath: string) => void;
  onAnalyzeFolderPathMetadata?: (folderPath: string, recursive: boolean) => void;
  onCancelPathAnalysis?: () => void;
  onCheckDuplicateFiles?: (folderPath: string, recursive: boolean) => void;
}

export function SidebarTree({
  roots,
  selectedFolder,
  expanded,
  childrenByPath,
  folderAnalysisByPath,
  folderStatusProgressByPath,
  onToggleExpand,
  onSelectFolder,
  onRemoveLibrary,
  onScanForFileChanges,
  onCancelMetadataScan,
  onAnalyzePhotos,
  onCancelAnalysis,
  onDetectFaces,
  onCancelFaceDetection,
  onIndexSemantic,
  onCancelSemanticIndex,
  onOpenFolderAiSummary,
  onAnalyzeFolderPathMetadata,
  onCancelPathAnalysis,
  onCheckDuplicateFiles,
}: SidebarTreeProps): ReactElement {
  const treeRef = useRef<HTMLDivElement | null>(null);
  const rootLabels = useMemo(() => libraryRootLabels(roots), [roots]);
  const metadataStatus = useDesktopStore((s) => s.metadataStatus);
  const isMetadataScanRunning = metadataStatus === "running";

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const targetNode = event.target as Node | null;
      if (!targetNode) return;
      if (isEventInsideTreeMenu(targetNode)) return;
      setOpenMenu(null, null);
    };
    // Capture phase so portals / React handlers can't stop it.
    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      // The tree goes away in icons only and with the sheet of a narrow window.
      setOpenMenu(null, null);
    };
  }, []);

  const panelVisible = useDesktopStore((s) => s.navigationPanel.visible);
  useEffect(() => {
    if (!panelVisible) setOpenMenu(null, null);
  }, [panelVisible]);

  return (
    <div ref={treeRef} className="flex min-w-full w-max flex-col">
      {roots.map((rootPath) => (
        <TreeNode
          key={rootPath}
          folderPath={rootPath}
          label={rootLabels.get(rootPath) ?? rootPath}
          fullLabel={rootPath}
          hasSubdirectories={null}
          selectedFolder={selectedFolder}
          expanded={expanded}
          childrenByPath={childrenByPath}
          folderAnalysisByPath={folderAnalysisByPath}
          folderStatusProgressByPath={folderStatusProgressByPath}
          level={0}
          onToggleExpand={onToggleExpand}
          onSelectFolder={onSelectFolder}
          onRemoveLibrary={onRemoveLibrary}
          onScanForFileChanges={onScanForFileChanges}
          onCancelMetadataScan={onCancelMetadataScan}
          isMetadataScanRunning={isMetadataScanRunning}
          onAnalyzePhotos={onAnalyzePhotos}
          onCancelAnalysis={onCancelAnalysis}
          onDetectFaces={onDetectFaces}
          onCancelFaceDetection={onCancelFaceDetection}
          onIndexSemantic={onIndexSemantic}
          onCancelSemanticIndex={onCancelSemanticIndex}
          onOpenFolderAiSummary={onOpenFolderAiSummary}
          onAnalyzeFolderPathMetadata={onAnalyzeFolderPathMetadata}
          onCancelPathAnalysis={onCancelPathAnalysis}
          onCheckDuplicateFiles={onCheckDuplicateFiles}
        />
      ))}
    </div>
  );
}

interface FolderToggleIconProps {
  expanded: boolean;
}

function FolderToggleIcon({ expanded }: FolderToggleIconProps): ReactElement {
  return expanded ? (
    <ChevronDown className="block shrink-0" size={16} strokeWidth={2.1} aria-hidden="true" />
  ) : (
    <ChevronRight className="block shrink-0" size={16} strokeWidth={2.1} aria-hidden="true" />
  );
}

interface TreeNodeProps {
  folderPath: string;
  label: string;
  /** Name and tooltip of the button, when the visible label is shorter. */
  fullLabel?: string;
  hasSubdirectories: boolean | null;
  selectedFolder: string | null;
  expanded: Set<string>;
  childrenByPath: Record<string, FolderNode[]>;
  folderAnalysisByPath: Record<string, FolderAnalysisStatus>;
  folderStatusProgressByPath: Record<string, FolderStatusProgress>;
  level: number;
  onToggleExpand: (folderPath: string) => void;
  onSelectFolder: (folderPath: string) => void;
  onRemoveLibrary: (rootPath: string) => void;
  onScanForFileChanges: (folderPath: string, recursive: boolean) => void;
  onCancelMetadataScan: () => void;
  isMetadataScanRunning: boolean;
  onAnalyzePhotos: (folderPath: string, recursive: boolean, overrideExisting: boolean) => void;
  onCancelAnalysis: () => void;
  onDetectFaces: (
    folderPath: string,
    recursive: boolean,
    overrideExisting: boolean,
    scope?: FaceDetectionRunScope,
  ) => void;
  onCancelFaceDetection: () => void;
  onIndexSemantic: (folderPath: string, recursive: boolean, overrideExisting: boolean) => void;
  onCancelSemanticIndex: () => void;
  onOpenFolderAiSummary: (folderPath: string) => void;
  onAnalyzeFolderPathMetadata?: (folderPath: string, recursive: boolean) => void;
  onCancelPathAnalysis?: () => void;
  onCheckDuplicateFiles?: (folderPath: string, recursive: boolean) => void;
}

function TreeNode({
  folderPath,
  label,
  fullLabel = label,
  hasSubdirectories,
  selectedFolder,
  expanded,
  childrenByPath,
  folderAnalysisByPath,
  folderStatusProgressByPath,
  level,
  onToggleExpand,
  onSelectFolder,
  onRemoveLibrary,
  onScanForFileChanges,
  onCancelMetadataScan,
  isMetadataScanRunning,
  onAnalyzePhotos,
  onCancelAnalysis,
  onDetectFaces,
  onCancelFaceDetection,
  onIndexSemantic,
  onCancelSemanticIndex,
  onOpenFolderAiSummary,
  onAnalyzeFolderPathMetadata,
  onCancelPathAnalysis,
  onCheckDuplicateFiles,
}: TreeNodeProps): ReactElement {
  const statusJobs = useDesktopStore((s) => s.folderScanningSettings.folderStatusJobs);
  const statusUnavailable = useDesktopStore((s) => s.folderStatusUnavailable);
  const statusDescriptionId = useId();
  const [scanIncludeSubfolders, setScanIncludeSubfolders] = useState(true);
  const [duplicateIncludeSubfolders, setDuplicateIncludeSubfolders] = useState(true);
  const menuOpen = useIsMenuOpen(folderPath);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const folderButtonRef = useRef<HTMLButtonElement | null>(null);
  // State and not a ref: the menu is mounted after its first position, and has to be measured then.
  const [menuElement, setMenuElement] = useState<HTMLDivElement | null>(null);
  const globalAnchor = useMenuAnchor();
  const [menuPosition, setMenuPosition] = useState<{ left: number; top: number } | null>(null);

  const closeMenu = useCallback(() => setOpenMenu(null, null), []);

  const computeMenuPosition = useCallback((): { left: number; top: number } | null => {
    if (!menuOpen || !globalAnchor) return null;
    const menuWidth = menuElement?.offsetWidth ?? 0;
    const menuHeight = menuElement?.offsetHeight ?? 0;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;

    // The top-left corner is at the cursor, or as near as the window allows.
    return {
      left: Math.max(margin, Math.min(globalAnchor.x, viewportW - menuWidth - margin)),
      top: Math.max(margin, Math.min(globalAnchor.y, viewportH - menuHeight - margin)),
    };
  }, [globalAnchor, menuElement, menuOpen]);

  // Track the menu position in viewport coords so it can overflow scroll containers.
  useLayoutEffect(() => {
    if (!menuOpen) {
      setMenuPosition(null);
      return;
    }

    const next = computeMenuPosition();
    setMenuPosition((prev) => (prev?.left === next?.left && prev?.top === next?.top ? prev : next));

    const handle = () => {
      const updated = computeMenuPosition();
      setMenuPosition((prev) =>
        prev?.left === updated?.left && prev?.top === updated?.top ? prev : updated,
      );
    };

    window.addEventListener("resize", handle);
    // Capture scroll from any scroll container (sidebar tree, main content, etc).
    window.addEventListener("scroll", handle, true);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && menuElement) {
      ro = new ResizeObserver(() => handle());
      ro.observe(menuElement);
    }

    return () => {
      window.removeEventListener("resize", handle);
      window.removeEventListener("scroll", handle, true);
      ro?.disconnect();
    };
  }, [computeMenuPosition, menuElement, menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || isDialogOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      if (menuElement?.contains(document.activeElement)) folderButtonRef.current?.focus();
      closeMenu();
    };
    // Before every listener of the document: Escape must not reach the sheet that can hold the menu.
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [closeMenu, menuElement, menuOpen]);

  const isExpanded = expanded.has(folderPath);
  const children = childrenByPath[folderPath] ?? [];
  const hasKnownChildren = children.length > 0;
  const hasLoadedChildren = Object.prototype.hasOwnProperty.call(childrenByPath, folderPath);
  const canExpand =
    hasSubdirectories !== null ? hasSubdirectories : hasLoadedChildren ? hasKnownChildren : true;
  const isJobRunning = folderAnalysisByPath[folderPath]?.state === "in_progress";
  const statusProgress = folderStatusProgressByPath[folderPath];
  const statusLines = folderStatusLines({
    running: isJobRunning,
    progress: statusProgress,
    jobs: statusJobs,
    unavailable: statusUnavailable,
  });
  const hasStatusLines = statusLines.length > 0;
  const rowClassName = cn(
    // Named, because the panel around the tree is a group without a name.
    "group/tree-row relative flex w-full items-center gap-0 rounded-md py-1 pl-1 pr-0",
    selectedFolder === folderPath && "bg-tint",
  );
  const isLibraryRoot = level === 0;
  const openMenuAt = useCallback(
    (anchor: { x: number; y: number }) => setOpenMenu(folderPath, anchor),
    [folderPath],
  );

  return (
    <div>
      <div
        ref={rowRef}
        className={rowClassName}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          openMenuAt({ x: event.clientX, y: event.clientY });
        }}
      >
        <div
          className="flex min-h-0 min-w-0 flex-1 items-center gap-1.5"
          style={{ paddingLeft: `${level === 0 ? 0 : 8 + level * 12}px` }}
        >
          {canExpand ? (
            <button
              type="button"
              className="inline-flex h-7 min-w-7 w-7 items-center justify-center border-0 bg-transparent p-1.5 shadow-none rounded-none"
              onClick={() => onToggleExpand(folderPath)}
              aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
              title={isExpanded ? "Collapse folder" : "Expand folder"}
            >
              <FolderToggleIcon expanded={isExpanded} />
            </button>
          ) : (
            <span className="inline-flex h-7 min-w-7 w-7 shrink-0" aria-hidden="true" />
          )}
          <button
            ref={folderButtonRef}
            type="button"
            className="flex min-w-0 flex-1 items-center justify-start gap-2 border-0 bg-transparent p-0 text-left shadow-none rounded-none"
            aria-label={fullLabel}
            aria-describedby={hasStatusLines ? statusDescriptionId : undefined}
            onClick={() => {
              if (canExpand && !isExpanded) {
                onToggleExpand(folderPath);
              }
              onSelectFolder(folderPath);
              closeMenu();
            }}
            title={fullLabel}
          >
            <FolderStatusMark
              running={isJobRunning}
              status={folderWorkStatus(statusProgress, statusJobs)}
              unavailable={statusUnavailable}
              hasJobs={statusJobs.length > 0}
              title={hasStatusLines ? statusLines.join("\n") : undefined}
            />
            <span className="min-w-0 whitespace-nowrap">{label}</span>
          </button>
          {hasStatusLines ? (
            <span hidden id={statusDescriptionId}>
              {statusLines.join(". ")}
            </span>
          ) : null}
        </div>
        <div
          data-sidebar-tree-menu
          className={cn(
            "sticky right-0 z-[2] flex shrink-0 items-center pl-1",
            selectedFolder === folderPath
              ? // The tint is see-through. On top of the solid color it hides a long name below the button.
                "bg-sidebar bg-linear-to-r from-tint to-tint"
              : "bg-sidebar",
            "opacity-0 pointer-events-none transition-opacity duration-[120ms] ease-in-out",
            menuOpen
              ? "pointer-events-auto opacity-100 transition-none"
              : "group-focus-within/tree-row:pointer-events-auto group-focus-within/tree-row:opacity-100 group-hover/tree-row:pointer-events-auto group-hover/tree-row:opacity-100",
          )}
        >
          <button
            type="button"
            data-sidebar-tree-menu
            className={buttonClass({ variant: "ghost", size: "iconSm", className: "focus-visible:-outline-offset-2" })}
            aria-label="More"
            title="More"
            onClick={(event) => {
              event.stopPropagation();
              const rect = (event.currentTarget as HTMLButtonElement).getBoundingClientRect();
              // Prefer opening aligned to the button, not arbitrary mouse position.
              if (menuOpen) {
                closeMenu();
              } else {
                openMenuAt({ x: Math.round(rect.left), y: Math.round(rect.bottom + 4) });
              }
            }}
          >
            <MoreVertical size={14} aria-hidden="true" />
          </button>
          {menuOpen && menuPosition
            ? createPortal(
                <SidebarTreeFolderMenu
                  menuRef={setMenuElement}
                  style={{
                    position: "fixed",
                    left: menuPosition.left,
                    top: menuPosition.top,
                    right: "auto",
                  }}
                  folderPath={folderPath}
                  isLibraryRoot={isLibraryRoot}
                  isMetadataScanRunning={isMetadataScanRunning}
                  scanIncludeSubfolders={scanIncludeSubfolders}
                  onScanIncludeSubfoldersChange={setScanIncludeSubfolders}
                  duplicateIncludeSubfolders={duplicateIncludeSubfolders}
                  onDuplicateIncludeSubfoldersChange={setDuplicateIncludeSubfolders}
                  onClose={closeMenu}
                  onOpenFolderAiSummary={onOpenFolderAiSummary}
                  onScanForFileChanges={onScanForFileChanges}
                  onCancelMetadataScan={onCancelMetadataScan}
                  onRemoveLibrary={onRemoveLibrary}
                  onAnalyzePhotos={onAnalyzePhotos}
                  onCancelAnalysis={onCancelAnalysis}
                  onDetectFaces={onDetectFaces}
                  onCancelFaceDetection={onCancelFaceDetection}
                  onIndexSemantic={onIndexSemantic}
                  onCancelSemanticIndex={onCancelSemanticIndex}
                  onAnalyzeFolderPathMetadata={onAnalyzeFolderPathMetadata}
                  onCancelPathAnalysis={onCancelPathAnalysis}
                  onCheckDuplicateFiles={onCheckDuplicateFiles}
                />,
                menuContainer(rowRef.current),
              )
            : null}
        </div>
      </div>

      {isExpanded && hasKnownChildren && (
        <div>
          {children.map((child) => (
            <TreeNode
              key={child.path}
              folderPath={child.path}
              label={child.name}
              hasSubdirectories={child.hasSubdirectories}
              selectedFolder={selectedFolder}
              expanded={expanded}
              childrenByPath={childrenByPath}
              folderAnalysisByPath={folderAnalysisByPath}
              folderStatusProgressByPath={folderStatusProgressByPath}
              level={level + 1}
              onToggleExpand={onToggleExpand}
              onSelectFolder={onSelectFolder}
              onRemoveLibrary={onRemoveLibrary}
              onScanForFileChanges={onScanForFileChanges}
              onCancelMetadataScan={onCancelMetadataScan}
              isMetadataScanRunning={isMetadataScanRunning}
              onAnalyzePhotos={onAnalyzePhotos}
              onCancelAnalysis={onCancelAnalysis}
              onDetectFaces={onDetectFaces}
              onCancelFaceDetection={onCancelFaceDetection}
              onIndexSemantic={onIndexSemantic}
              onCancelSemanticIndex={onCancelSemanticIndex}
              onOpenFolderAiSummary={onOpenFolderAiSummary}
              onAnalyzeFolderPathMetadata={onAnalyzeFolderPathMetadata}
              onCancelPathAnalysis={onCancelPathAnalysis}
              onCheckDuplicateFiles={onCheckDuplicateFiles}
            />
          ))}
        </div>
      )}
    </div>
  );
}

