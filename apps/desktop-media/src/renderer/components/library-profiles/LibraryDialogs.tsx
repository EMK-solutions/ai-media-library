import type { ReactElement } from "react";
import { LibraryBig } from "lucide-react";
import { useLibraryUiActions } from "../../hooks/use-library-ui-actions";
import { useDesktopStore } from "../../stores/desktop-store";
import type { LibraryDialogState } from "../../stores/library-profiles-slice";
import { ConfirmActionDialog } from "../ConfirmActionDialog";
import { Notice } from "../ui/notice";
import { LIBRARY_TEXT } from "./library-text";
import { LibraryDialogBody } from "./LibraryDialogBody";

function titleAndConfirm(dialog: LibraryDialogState): { title: string; confirmLabel: string | null } {
  switch (dialog.kind) {
    case "create":
      return { title: LIBRARY_TEXT.newLibrary, confirmLabel: LIBRARY_TEXT.createConfirm };
    case "rename":
      return { title: LIBRARY_TEXT.renameTitle(dialog.library.name), confirmLabel: LIBRARY_TEXT.rename };
    case "restore":
      return { title: LIBRARY_TEXT.restoreTitle(dialog.library.name), confirmLabel: LIBRARY_TEXT.restore };
    case "remove":
      return { title: LIBRARY_TEXT.removeTitle(dialog.library.name), confirmLabel: LIBRARY_TEXT.remove };
    case "switch":
      return {
        title: LIBRARY_TEXT.switchTitle(dialog.library.name),
        confirmLabel: dialog.runningWork.length > 0 ? LIBRARY_TEXT.stopAndOpen : LIBRARY_TEXT.open,
      };
    case "folder-blocked":
      return {
        title: LIBRARY_TEXT.blockedTitle,
        // No folder can be added at the moment.
        confirmLabel: dialog.isForNow ? null : LIBRARY_TEXT.chooseAnother,
      };
  }
}

/**
 * Every question of the library UI. One dialog stays mounted for all kinds, so that the focus
 * returns correctly when creating turns into switching.
 */
export function LibraryDialogs({ onChooseFolder }: { onChooseFolder: () => void }): ReactElement {
  const dialog = useDesktopStore((state) => state.libraryProfiles.dialog);
  const busy = useDesktopStore((state) => state.libraryProfiles.busy);
  const nameDraft = useDesktopStore((state) => state.libraryProfiles.nameDraft);
  const error = useDesktopStore((state) => state.libraryProfiles.error);
  const actions = useLibraryUiActions();

  const confirm = (): void => {
    if (dialog?.kind !== "folder-blocked") {
      void actions.confirmDialog();
      return;
    }
    actions.closeDialog();
    onChooseFolder();
  };
  const texts = dialog ? titleAndConfirm(dialog) : { title: "", confirmLabel: "" };

  return (
    <ConfirmActionDialog
      open={dialog !== null}
      title={texts.title}
      confirmLabel={texts.confirmLabel}
      cancelLabel={texts.confirmLabel === null ? LIBRARY_TEXT.close : undefined}
      isBusy={busy !== null}
      tone="default"
      icon={LibraryBig}
      onConfirm={confirm}
      onCancel={actions.closeDialog}
    >
      {busy === "restarting" ? (
        <p role="status">{LIBRARY_TEXT.restarting}</p>
      ) : dialog ? (
        <>
          <LibraryDialogBody
            dialog={dialog}
            nameDraft={nameDraft}
            nameProblem={error?.isNameProblem ? error.message : null}
            readOnly={busy !== null}
            onNameChange={actions.setNameDraft}
            onSubmit={() => void actions.confirmDialog()}
          />
          {error && !error.isNameProblem ? (
            <Notice tone="failed" className="mt-3 [overflow-wrap:anywhere]">
              {error.message}
            </Notice>
          ) : null}
        </>
      ) : null}
    </ConfirmActionDialog>
  );
}
