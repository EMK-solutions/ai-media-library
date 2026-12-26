import { useEffect, useId, useRef, type ReactElement, type ReactNode } from "react";
import { AlertTriangle, Loader2, type LucideIcon } from "lucide-react";
import { useDialogFocus } from "../hooks/use-dialog-focus";
import { cn } from "../lib/cn";
import { buttonClass } from "./ui/button-class";
import { HelpButton } from "./ui/help-button";

export function ConfirmActionDialog({
  open,
  title,
  confirmLabel,
  cancelLabel = "Cancel",
  isBusy,
  tone = "destructive",
  icon: Icon = AlertTriangle,
  contentTextClassName,
  helpAriaLabel = "Help",
  onHelp,
  children,
  onConfirm,
  onCancel,
  onEscape = onCancel,
}: {
  open: boolean;
  title: string;
  /** `null` for a message without a question. Then only the cancel button is there. */
  confirmLabel: string | null;
  cancelLabel?: string;
  isBusy: boolean;
  tone?: "destructive" | "default";
  /** Pass one for a neutral question, where the warning triangle would be wrong. */
  icon?: LucideIcon;
  /** Has no effect on the look any more: Cancel always has the first focus and the red button stands out. */
  emphasizeCancel?: boolean;
  /** Optional typography for the body region below the title (defaults to small muted text). */
  contentTextClassName?: string;
  helpAriaLabel?: string;
  /** Optional header Help control (e.g. open a guided wizard). */
  onHelp?: () => void;
  children: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  /** Pass one when the cancel button does more than close the dialog. */
  onEscape?: () => void;
}): ReactElement | null {
  const titleId = useId();
  const dialogRef = useDialogFocus(open, (event) => {
    if (event.key === "Escape" && !isBusy) onEscape();
  });
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const wasBusyRef = useRef(isBusy);
  // A button that gets disabled loses the focus. When the work was refused, it goes to Cancel.
  useEffect(() => {
    const wasBusy = wasBusyRef.current;
    wasBusyRef.current = isBusy;
    if (wasBusy && !isBusy && open && document.activeElement === document.body) cancelRef.current?.focus();
  }, [isBusy, open]);
  if (!open) return null;
  const destructive = tone === "destructive";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-5">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-2xl outline-none"
      >
        <div className="flex items-start gap-3">
          <Icon
            className={cn("size-6 shrink-0", destructive ? "text-destructive" : "text-primary")}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 id={titleId} className="min-w-0 break-words text-base font-semibold text-foreground">
                {title}
              </h3>
              {onHelp ? <HelpButton label={helpAriaLabel} onClick={onHelp} /> : null}
            </div>
            <div className={cn("mt-2 text-sm leading-6 text-muted-foreground", contentTextClassName)}>{children}</div>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button ref={cancelRef} type="button" autoFocus disabled={isBusy} onClick={onCancel} className={buttonClass()}>
            {cancelLabel}
          </button>
          {confirmLabel === null ? null : (
            <button
              type="button"
              disabled={isBusy}
              onClick={onConfirm}
              className={buttonClass({ variant: destructive ? "danger" : "primary" })}
            >
              {isBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
