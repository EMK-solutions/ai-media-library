import type { ReactElement } from "react";
import type { RunningWorkItem } from "../../../shared/library-profile-ipc";
import type { LibraryDialogState } from "../../stores/library-profiles-slice";
import { LIBRARY_TEXT } from "./library-text";
import { LibraryNameField } from "./LibraryNameField";

const SHOWN_WORK_ITEMS = 5;

function RunningWork({ items }: { items: RunningWorkItem[] }): ReactElement {
  const more = items.length - SHOWN_WORK_ITEMS;
  return (
    <div className="mt-2">
      <p>{LIBRARY_TEXT.runningWork}</p>
      <ul className="my-1 list-disc pl-5 text-foreground [overflow-wrap:anywhere]">
        {items.slice(0, SHOWN_WORK_ITEMS).map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
      {more > 0 ? <p>{LIBRARY_TEXT.moreWork(more)}</p> : null}
    </div>
  );
}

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
          {dialog.runningWork.length > 0 ? <RunningWork items={dialog.runningWork} /> : null}
        </>
      );
    case "folder-blocked":
      return (
        <>
          <p className="[overflow-wrap:anywhere]">{dialog.message}</p>
          <p className="mt-2">{LIBRARY_TEXT.blockedBody}</p>
        </>
      );
  }
}
