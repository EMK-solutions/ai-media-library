import type { ReactElement } from "react";
import { Pencil, X } from "lucide-react";
import type { LibraryProfileSummary } from "../../../shared/library-profile-ipc";
import { useLibraryUiActions } from "../../hooks/use-library-ui-actions";
import { buttonClass } from "../ui/button-class";
import { LIBRARY_TEXT } from "./library-text";

/** One library in Settings: its name and data folder, with what can be done with it. */
export function LibraryRow({
  library,
  canAddLibrary,
}: {
  library: LibraryProfileSummary;
  /** False at the limit, so a removed library cannot be restored. */
  canAddLibrary: boolean;
}): ReactElement {
  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="font-medium text-foreground [overflow-wrap:anywhere]">{library.name}</div>
        <div className="break-all font-mono text-xs text-muted-foreground">{library.folderPath}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {library.removedAt === null ? (
          <LibraryActions library={library} />
        ) : (
          <RestoreButton library={library} disabled={!canAddLibrary} />
        )}
      </div>
    </li>
  );
}

function LibraryActions({ library }: { library: LibraryProfileSummary }): ReactElement {
  const actions = useLibraryUiActions();
  const renameLabel = LIBRARY_TEXT.renameTitle(library.name);
  const removeLabel = LIBRARY_TEXT.removeLabel(library.name);
  return (
    <>
      {library.isOpen ? (
        <span className="text-xs text-primary">{LIBRARY_TEXT.openNow}</span>
      ) : (
        <button
          type="button"
          aria-label={LIBRARY_TEXT.openOther(library.name)}
          className={buttonClass({ size: "sm" })}
          onClick={() => actions.openDialog({ kind: "switch", library, runningWork: [] })}
        >
          {LIBRARY_TEXT.open}
        </button>
      )}
      <button
        type="button"
        title={renameLabel}
        aria-label={renameLabel}
        className={buttonClass({ variant: "ghost", size: "iconSm" })}
        onClick={() => actions.openDialog({ kind: "rename", library })}
      >
        <Pencil size={16} aria-hidden="true" />
      </button>
      {library.isDefault || library.isOpen ? (
        // Keeps the rename icons of all rows in one column.
        <span aria-hidden="true" className="size-6" />
      ) : (
        <button
          type="button"
          title={removeLabel}
          aria-label={removeLabel}
          className={buttonClass({ variant: "ghost", size: "iconSm" })}
          onClick={() => actions.openDialog({ kind: "remove", library })}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

function RestoreButton({
  library,
  disabled,
}: {
  library: LibraryProfileSummary;
  disabled: boolean;
}): ReactElement {
  const actions = useLibraryUiActions();
  return (
    <button
      type="button"
      disabled={disabled}
      title={disabled ? LIBRARY_TEXT.limit : undefined}
      aria-label={LIBRARY_TEXT.restoreTitle(library.name)}
      className={buttonClass({ size: "sm" })}
      onClick={() => void actions.restoreLibrary(library)}
    >
      {LIBRARY_TEXT.restore}
    </button>
  );
}
