import { useEffect, useId, useRef, type ReactElement } from "react";
import { Loader2 } from "lucide-react";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import { buttonClass } from "../components/ui/button-class";
import { Notice } from "../components/ui/notice";
import { useDialogFocus } from "../hooks/use-dialog-focus";
import { useLibraryUiActions } from "../hooks/use-library-ui-actions";
import { useDesktopStore } from "../stores/desktop-store";

/** A library name can be long and without spaces, so these buttons grow instead of cutting it. */
const BUTTON_CLASS = "h-auto min-h-8 w-full py-1.5 [overflow-wrap:anywhere]";

/**
 * Shown when the open library cannot be opened. It offers to try again and to open another one,
 * both of which restart the app.
 */
export function LibraryOpenFailure({ error }: { error: string }): ReactElement {
  const list = useDesktopStore((state) => state.libraryProfiles.list);
  const busy = useDesktopStore((state) => state.libraryProfiles.busy);
  const requestError = useDesktopStore((state) => state.libraryProfiles.error);
  const actions = useLibraryUiActions();
  const titleId = useId();
  const reasonId = useId();
  const dialogRef = useDialogFocus(true);
  const retryRef = useRef<HTMLButtonElement | null>(null);
  const wasBusyRef = useRef(false);

  // A button that gets disabled loses the focus. When the restart was refused, it goes back.
  useEffect(() => {
    const wasBusy = wasBusyRef.current;
    wasBusyRef.current = busy !== null;
    if (wasBusy && busy === null && document.activeElement === document.body) retryRef.current?.focus();
  }, [busy]);

  const libraries = list.status === "ready" ? list.libraries.filter((library) => library.removedAt === null) : [];
  const open = libraries.find((library) => library.isOpen);
  const others = libraries.filter((library) => !library.isOpen);
  const name = libraries.length > 1 ? open?.name : undefined;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-background/85 p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={reasonId}
        tabIndex={-1}
        className="flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-card p-8 shadow-2xl outline-none [overflow-wrap:anywhere]"
      >
        <h1 id={titleId} className="text-base font-semibold text-foreground">
          {LIBRARY_TEXT.failedTitle(name)}
        </h1>
        <div className="flex flex-col gap-2">
          <p id={reasonId} className="text-sm text-muted-foreground">
            {error}
          </p>
          {open && !error.includes(open.folderPath) ? (
            <p className="break-all font-mono text-xs text-muted-foreground">{open.folderPath}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <button
            ref={retryRef}
            type="button"
            disabled={busy !== null}
            onClick={() => void actions.retryOpen()}
            className={buttonClass({ variant: "primary", className: BUTTON_CLASS })}
          >
            {LIBRARY_TEXT.tryAgain}
          </button>
          {others.length > 0 ? (
            <div className="-mr-1 flex max-h-60 flex-col gap-2 overflow-y-auto pr-1">
              {others.map((library) => (
                <button
                  key={library.id}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void actions.openLibraryNow(library.id)}
                  className={buttonClass({ className: `${BUTTON_CLASS} focus-visible:-outline-offset-2` })}
                >
                  {LIBRARY_TEXT.openOther(library.name)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {busy === "restarting" ? (
          <p role="status" className="flex items-start gap-2 text-sm text-muted-foreground">
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden="true" />
            {LIBRARY_TEXT.restarting}
          </p>
        ) : null}
        {requestError ? <Notice tone="failed">{requestError.message}</Notice> : null}
      </div>
    </div>
  );
}
