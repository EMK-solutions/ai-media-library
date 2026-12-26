import { useId, type ReactElement } from "react";
import { FolderMinus } from "lucide-react";
import type { ForgetFolderRecordsProgress } from "../../shared/folder-records-ipc";
import { useRemoveFolderActions } from "../hooks/use-remove-folder-actions";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import type { RemoveFolderDialogState } from "../stores/remove-folder-slice";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { RunningWorkList } from "./RunningWorkList";
import { Notice } from "./ui/notice";
import { ProgressBar } from "./ui/progress-bar";

function confirmLabelOf(dialog: RemoveFolderDialogState | null): string {
  if (!dialog?.deleteRecords) return UI_TEXT.removeFolderConfirm;
  return dialog.runningWork.length > 0 ? UI_TEXT.removeFolderStopAndDelete : UI_TEXT.removeFolderAndDelete;
}

/** Asks how to remove a folder from the library. Its records are deleted only when the user chooses it. */
export function RemoveFolderDialog(): ReactElement {
  const dialog = useDesktopStore((state) => state.removeFolderDialog);
  const actions = useRemoveFolderActions();

  return (
    <ConfirmActionDialog
      open={dialog !== null}
      title={dialog ? UI_TEXT.removeFolderTitle(dialog.folderPath) : ""}
      confirmLabel={confirmLabelOf(dialog)}
      isBusy={dialog?.busy ?? false}
      tone={dialog?.deleteRecords ? "destructive" : "default"}
      icon={dialog?.deleteRecords ? undefined : FolderMinus}
      onConfirm={() => void actions.confirmRemoveFolder()}
      onCancel={actions.closeRemoveFolderDialog}
    >
      {dialog?.busy ? (
        <DeletionProgress progress={dialog.progress} />
      ) : dialog ? (
        <RemoveFolderQuestion dialog={dialog} onDeleteRecordsChange={actions.setDeleteRecords} />
      ) : null}
    </ConfirmActionDialog>
  );
}

function RemoveFolderQuestion({
  dialog,
  onDeleteRecordsChange,
}: {
  dialog: RemoveFolderDialogState;
  onDeleteRecordsChange: (deleteRecords: boolean) => void;
}): ReactElement {
  const warningId = useId();
  return (
    <>
      <p>{UI_TEXT.removeFolderBody}</p>
      <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-foreground">
        <input
          type="checkbox"
          className="mt-1 size-4 shrink-0 cursor-pointer"
          checked={dialog.deleteRecords}
          aria-describedby={dialog.deleteRecords ? warningId : undefined}
          onChange={(event) => onDeleteRecordsChange(event.target.checked)}
        />
        <span>{UI_TEXT.removeFolderDeleteRecords(dialog.itemCount)}</span>
      </label>
      {dialog.deleteRecords ? (
        <p id={warningId} className="mt-1 pl-6.5">
          {UI_TEXT.removeFolderWarning}
        </p>
      ) : null}
      {dialog.runningWork.length > 0 ? <RunningWorkList items={dialog.runningWork} /> : null}
      {dialog.error ? (
        <Notice tone="failed" className="mt-3 [overflow-wrap:anywhere]">
          {dialog.error}
        </Notice>
      ) : null}
    </>
  );
}

function DeletionProgress({ progress }: { progress: ForgetFolderRecordsProgress | null }): ReactElement {
  if (progress === null) return <p role="status">{UI_TEXT.removeFolderStopping}</p>;
  const { deletedCount, totalCount } = progress;
  return (
    <>
      <p>{UI_TEXT.removeFolderProgress(deletedCount, totalCount)}</p>
      <ProgressBar
        className="mt-2"
        label={UI_TEXT.removeFolderProgressLabel}
        percent={totalCount > 0 ? Math.round((deletedCount / totalCount) * 100) : 0}
      />
    </>
  );
}
