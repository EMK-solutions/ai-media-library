import type { ReactElement } from "react";
import { buttonClass } from "../ui/button-class";
import { CloseViewButton } from "../ui/close-view-button";
import { PageActions } from "../ui/page-actions";

export type DuplicateViewMode = "by-folder" | "by-file";

/**
 * Actions of the duplicates view in the top bar, also while the scan runs, and the warnings of the scan in the
 * page. Without `onViewModeChange` the switch is off.
 */
export function DuplicateFilesHeader({
  warnings = [],
  viewMode,
  onViewModeChange,
  onClose,
}: {
  warnings?: readonly string[];
  viewMode: DuplicateViewMode;
  onViewModeChange?: (next: DuplicateViewMode) => void;
  onClose: () => void;
}): ReactElement {
  const switchOff = onViewModeChange === undefined;
  return (
    <>
      <PageActions>
        <button
          type="button"
          className={buttonClass({ size: "sm", selected: viewMode === "by-folder" })}
          aria-pressed={viewMode === "by-folder"}
          disabled={switchOff}
          onClick={() => onViewModeChange?.("by-folder")}
        >
          By folder
        </button>
        <button
          type="button"
          className={buttonClass({ size: "sm", selected: viewMode === "by-file" })}
          aria-pressed={viewMode === "by-file"}
          disabled={switchOff}
          title={switchOff ? "Available when the scan completes" : undefined}
          onClick={() => onViewModeChange?.("by-file")}
        >
          By file
        </button>
        <CloseViewButton label="Exit duplicates view" onClick={onClose} />
      </PageActions>
      {warnings.length > 0 ? (
        <div className="shrink-0 border-b border-border px-4 py-2 text-sm text-warning">
          {warnings.map((line) => (
            <p key={line} className="m-0">
              {line}
            </p>
          ))}
        </div>
      ) : null}
    </>
  );
}
