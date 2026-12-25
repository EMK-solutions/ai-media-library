import type { ReactElement } from "react";
import { useDialogFocus } from "../hooks/use-dialog-focus";
import { buttonClass } from "./ui/button-class";

export function PipelineBlockedDialog({ onClose }: { onClose: () => void }): ReactElement {
  const dialogRef = useDialogFocus(true);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Pipeline already running"
        tabIndex={-1}
        className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-2xl outline-none"
      >
        <p className="text-sm text-foreground">Please cancel currently running process or wait until it finishes</p>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            className={buttonClass({ variant: "primary" })}
            onClick={onClose}
            aria-label="Close dialog"
            title="Close"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
