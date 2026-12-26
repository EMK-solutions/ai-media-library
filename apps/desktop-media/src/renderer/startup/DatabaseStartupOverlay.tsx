import type { ReactElement } from "react";
import type { DatabaseStartupProgressEvent } from "../../shared/database-startup";
import { LibraryOpenFailure } from "./LibraryOpenFailure";

export function DatabaseStartupOverlay({
  status,
}: {
  status: DatabaseStartupProgressEvent;
}): ReactElement | null {
  if (status.stage === "ready") return null;
  if (status.stage === "failed") return <LibraryOpenFailure error={status.error ?? status.label} />;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-background/85 p-6"
      role="status"
      aria-live="polite"
      aria-busy
    >
      <div className="flex w-full max-w-lg flex-col items-center gap-4 rounded-lg border border-border bg-card px-10 py-12 text-center shadow-2xl">
        <div
          className="size-16 animate-spin rounded-full border-4 border-border border-t-primary"
          aria-hidden="true"
        />
        <h1 className="text-base font-semibold text-foreground">Loading database…</h1>
        <p className="text-sm text-muted-foreground">{status.label}</p>
      </div>
    </div>
  );
}
