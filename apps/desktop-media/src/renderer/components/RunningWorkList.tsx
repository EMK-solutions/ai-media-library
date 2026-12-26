import type { ReactElement } from "react";
import type { RunningWorkItem } from "../../shared/library-profile-ipc";
import { LIBRARY_TEXT } from "./library-profiles/library-text";

const SHOWN_WORK_ITEMS = 5;

/** The work that a question is about to stop. */
export function RunningWorkList({ items }: { items: RunningWorkItem[] }): ReactElement {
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
