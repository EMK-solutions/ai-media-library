import type { ReactElement } from "react";
import type { LibraryDialogState } from "../../stores/library-profiles-slice";
import { RunningWorkList } from "../RunningWorkList";
import { LIBRARY_TEXT } from "./library-text";
import { LibraryNameField } from "./LibraryNameField";

/** What a library dialog says and asks, without its title and buttons. */
export function LibraryDialogBody({
  dialog,
  nameDraft,
  nameProblem,
  readOnly,
  onNameChange,
  onSubmit,
}: {
  dialog: LibraryDialogState;
  nameDraft: string;
  nameProblem: string | null;
  readOnly: boolean;
  onNameChange: (name: string) => void;
  onSubmit: () => void;
}): ReactElement {
  const nameField = (
    <LibraryNameField
      value={nameDraft}
      problem={nameProblem}
      readOnly={readOnly}
      onChange={onNameChange}
      onSubmit={onSubmit}
    />
  );
  switch (dialog.kind) {
    case "create":
      return (
        <>
          <p>{LIBRARY_TEXT.createBody}</p>
          {nameField}
        </>
      );
    case "rename":
    case "restore":
      return nameField;
    case "remove":
      return <p>{LIBRARY_TEXT.removeBody}</p>;
    case "switch":
      return (
        <>
          <p>{LIBRARY_TEXT.switchBody}</p>
          {dialog.runningWork.length > 0 ? <RunningWorkList items={dialog.runningWork} /> : null}
        </>
      );
    case "folder-blocked":
      return (
        <>
          <p className="[overflow-wrap:anywhere]">{dialog.message}</p>
          {dialog.isForNow ? null : <p className="mt-2">{LIBRARY_TEXT.blockedBody}</p>}
        </>
      );
  }
}
