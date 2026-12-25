import type { ReactElement } from "react";
import { ArrowLeft } from "lucide-react";
import { ToolbarIconButton } from "../ToolbarIconButton";
import { buttonClass } from "../ui/button-class";
import { PageHeader } from "../ui/page-header";

export type DuplicateViewMode = "by-folder" | "by-file";

/** Title row of the duplicates view, also while the scan runs. Without `onViewModeChange` the switch is off. */
export function DuplicateFilesHeader({
  folderPath,
  recursive,
  warnings = [],
  backLabel,
  onBack,
  viewMode,
  onViewModeChange,
}: {
  folderPath: string;
  recursive: boolean;
  warnings?: readonly string[];
  backLabel: string;
  onBack: () => void;
  viewMode: DuplicateViewMode;
  onViewModeChange?: (next: DuplicateViewMode) => void;
}): ReactElement {
  const switchOff = onViewModeChange === undefined;
  return (
    <header className="flex shrink-0 items-start gap-2 border-b border-border px-4 py-2">
      <ToolbarIconButton title={backLabel} onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" />
      </ToolbarIconButton>
      <PageHeader
        className="min-w-0 flex-1"
        title={
          <>
            <span>Duplicates in folder</span>
            {recursive ? (
              <span className="ml-1.5 text-sm font-normal text-muted-foreground">(with subfolders)</span>
            ) : null}
          </>
        }
        description={
          <>
            <p className="m-0 truncate" title={folderPath}>
              {folderPath}
            </p>
            {warnings.map((line) => (
              <p key={line} className="m-0 text-warning">
                {line}
              </p>
            ))}
          </>
        }
        actions={
          <div className="flex gap-1">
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
          </div>
        }
      />
    </header>
  );
}
