import type { ReactElement } from "react";
import { cn } from "../../lib/cn";
import { UI_TEXT } from "../../lib/ui-text";

function insightsSubRowClassName(selected: boolean): string {
  return cn(
    "block w-full truncate rounded-md border text-left text-sm font-normal shadow-none hover:bg-muted focus-visible:-outline-offset-2",
    "py-1.5 pl-7 pr-5",
    selected
      ? "border-transparent bg-tint text-foreground hover:bg-tint"
      : "border-transparent bg-transparent text-foreground",
  );
}

export function DesktopSidebarInsightsSection({
  isFolderAnalysisActive,
  isWronglyRotatedImagesActive,
  isDuplicateFilesActive,
  onOpenFolderAnalysis,
  onOpenWronglyRotatedImages,
  onOpenDuplicateFiles,
}: {
  isFolderAnalysisActive: boolean;
  isWronglyRotatedImagesActive: boolean;
  isDuplicateFilesActive: boolean;
  onOpenFolderAnalysis: () => void;
  onOpenWronglyRotatedImages: () => void;
  onOpenDuplicateFiles: () => void;
}): ReactElement {
  return (
    <div className="space-y-0.5 pb-1">
      <button
        type="button"
        onClick={onOpenFolderAnalysis}
        className={insightsSubRowClassName(isFolderAnalysisActive)}
      >
        {UI_TEXT.insightsFolderAnalysisStatusNav}
      </button>
      <button
        type="button"
        onClick={onOpenWronglyRotatedImages}
        className={insightsSubRowClassName(isWronglyRotatedImagesActive)}
      >
        {UI_TEXT.insightsWronglyRotatedImagesNav}
      </button>
      <button
        type="button"
        onClick={onOpenDuplicateFiles}
        className={insightsSubRowClassName(isDuplicateFilesActive)}
      >
        {UI_TEXT.insightsDuplicateFilesNav}
      </button>
    </div>
  );
}
