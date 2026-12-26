import type { ReactElement } from "react";
import type { RunningWorkItem } from "../../shared/library-profile-ipc";
import { LIBRARY_TEXT } from "./library-profiles/library-text";

const SHOWN_WORK_ITEMS = 5;

/** The work that a question is about to stop. Two jobs of the same kind have the same label and show once. */
export function RunningWorkList({ items }: { items: RunningWorkItem[] }): ReactElement {
  const labels = [...new Set(items.map((item) => item.label))];
  const more = labels.length - SHOWN_WORK_ITEMS;
  return (
    <div className="mt-2">
      <p>{LIBRARY_TEXT.runningWork}</p>
      <ul className="my-1 list-disc pl-5 text-foreground [overflow-wrap:anywhere]">
        {labels.slice(0, SHOWN_WORK_ITEMS).map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
      {more > 0 ? <p>{LIBRARY_TEXT.moreWork(more)}</p> : null}
    </div>
  );
}
