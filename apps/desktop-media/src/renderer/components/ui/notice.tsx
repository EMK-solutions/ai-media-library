import type { ReactElement, ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "../../lib/cn";

/** Message box. `failed` is read out at once by screen readers. */
export function Notice({
  tone,
  children,
  action,
  className,
}: {
  tone: "attention" | "failed";
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}): ReactElement {
  const failed = tone === "failed";
  return (
    <div
      role={failed ? "alert" : undefined}
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm text-foreground",
        failed ? "border-destructive bg-destructive/15" : "border-warning/50 bg-warning/10",
        className,
      )}
    >
      <TriangleAlert
        size={16}
        aria-hidden="true"
        className={cn("mt-0.5 shrink-0", failed ? "text-destructive" : "text-warning")}
      />
      <div className="min-w-0 flex-1">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
