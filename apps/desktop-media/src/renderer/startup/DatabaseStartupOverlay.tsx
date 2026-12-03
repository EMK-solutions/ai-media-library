import type { ReactElement } from "react";
import type { DatabaseStartupProgressEvent } from "../../shared/database-startup";

export function DatabaseStartupOverlay({
  status,
}: {
  status: DatabaseStartupProgressEvent;
}): ReactElement | null {
  if (status.stage === "ready") return null;

  const failed = status.stage === "failed";
  const title = failed ? "Could not open the database" : "Loading database…";
  const detail = failed ? (status.error ?? status.label) : status.label;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-background/85 p-6"
      role="status"
      aria-live="polite"
      aria-busy={failed ? undefined : true}
    >
      <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-xl border border-border bg-card px-10 py-12 text-center shadow-lg">
        {failed ? null : (
          <div
            className="h-16 w-16 animate-spin rounded-full border-4 border-muted border-t-primary"
            aria-hidden="true"
          />
        )}
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="text-base text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
