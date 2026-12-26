import { useEffect, useRef, type ReactElement, type RefObject } from "react";
import { Plus } from "lucide-react";
import { SettingsSectionCard } from "@emk/media-viewer";
import { useLibraryUiActions } from "../../hooks/use-library-ui-actions";
import { useDesktopStore } from "../../stores/desktop-store";
import type { LibraryListState } from "../../stores/library-profiles-slice";
import { buttonClass } from "../ui/button-class";
import { Notice } from "../ui/notice";
import { LibraryRow } from "./LibraryRow";
import { LIBRARY_TEXT } from "./library-text";

/** The card "Libraries" in Settings. */
export function LibraryManagementSection(): ReactElement {
  return (
    <SettingsSectionCard title={LIBRARY_TEXT.libraries}>
      <LibraryManagement />
    </SettingsSectionCard>
  );
}

/** Opens, scrolls to and focuses the card when "Manage libraries" asked for it. */
function useManagementRequest(): RefObject<HTMLDivElement | null> {
  const requested = useDesktopStore((state) => state.libraryProfiles.managementRequested);
  const actions = useLibraryUiActions();
  const contentRef = useRef<HTMLDivElement | null>(null);

  // An effect, because the card can be on screen already.
  useEffect(() => {
    const card = contentRef.current?.closest("details");
    if (!requested || !card) return;
    card.open = true;
    card.scrollIntoView({ block: "start" });
    card.querySelector("summary")?.focus({ preventScroll: true });
    actions.clearManagementRequest();
  }, [requested, actions]);

  return contentRef;
}

/** Removing or restoring moves the row away with its focused button. Then the focus goes to the card. */
function useFocusAfterMove(contentRef: RefObject<HTMLDivElement | null>): void {
  const removedIds = useDesktopStore(({ libraryProfiles: { list } }) =>
    list.status === "ready"
      ? list.libraries.filter((library) => library.removedAt !== null).map((library) => library.id).join()
      : null,
  );
  const dialogOpen = useDesktopStore((state) => state.libraryProfiles.dialog !== null);
  const knownIdsRef = useRef(removedIds);

  useEffect(() => {
    // The list changes before the dialog closes.
    if (dialogOpen || removedIds === null) return;
    const moved = knownIdsRef.current !== null && knownIdsRef.current !== removedIds;
    knownIdsRef.current = removedIds;
    if (!moved || document.activeElement !== document.body) return;
    contentRef.current?.closest("details")?.querySelector("summary")?.focus();
  }, [contentRef, dialogOpen, removedIds]);
}

function LibraryManagement(): ReactElement {
  const list = useDesktopStore((state) => state.libraryProfiles.list);
  // An open dialog shows its error itself.
  const error = useDesktopStore((state) =>
    state.libraryProfiles.dialog === null ? state.libraryProfiles.error : null,
  );
  const actions = useLibraryUiActions();
  const contentRef = useManagementRequest();
  useFocusAfterMove(contentRef);

  return (
    <div ref={contentRef} className="space-y-3">
      <p className="text-muted-foreground">{LIBRARY_TEXT.cardBody}</p>
      {error ? (
        <Notice tone="failed" className="[overflow-wrap:anywhere]">
          {error.message}
        </Notice>
      ) : null}
      {list.status === "loading" ? <p className="text-muted-foreground">{LIBRARY_TEXT.loading}</p> : null}
      {list.status === "failed" ? (
        <Notice
          tone="failed"
          className="[overflow-wrap:anywhere]"
          action={
            <button type="button" className={buttonClass({ size: "sm" })} onClick={() => void actions.loadLibraries()}>
              {LIBRARY_TEXT.tryAgain}
            </button>
          }
        >
          {list.message}
        </Notice>
      ) : null}
      {list.status === "ready" ? <Libraries list={list} /> : null}
    </div>
  );
}

function Libraries({ list }: { list: Extract<LibraryListState, { status: "ready" }> }): ReactElement {
  const actions = useLibraryUiActions();
  const kept = list.libraries.filter((library) => library.removedAt === null);
  const removed = list.libraries.filter((library) => library.removedAt !== null);
  const rows = (libraries: typeof kept): ReactElement => (
    <ul className="list-none divide-y divide-border p-0">
      {libraries.map((library) => (
        <LibraryRow key={library.id} library={library} canAddLibrary={list.canAddLibrary} />
      ))}
    </ul>
  );

  return (
    <>
      {rows(kept)}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!list.canAddLibrary}
          className={buttonClass()}
          onClick={() => actions.openDialog({ kind: "create" })}
        >
          <Plus size={16} aria-hidden="true" />
          {LIBRARY_TEXT.newLibrary}
        </button>
        {list.canAddLibrary ? null : <span className="text-xs text-muted-foreground">{LIBRARY_TEXT.limit}</span>}
      </div>
      {removed.length > 0 ? (
        <div>
          <h4 className="text-xs font-normal text-muted-foreground">{LIBRARY_TEXT.removed}</h4>
          {rows(removed)}
        </div>
      ) : null}
    </>
  );
}
