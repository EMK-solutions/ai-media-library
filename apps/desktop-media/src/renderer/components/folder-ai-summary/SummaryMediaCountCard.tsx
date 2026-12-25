import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { PendingSpinner } from "./SummaryStatusPrimitives";

export function SummaryMediaCountCard({
  icon: Icon,
  label,
  count,
  loading = false,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
  loading?: boolean;
}): ReactElement {
  return (
    <section className="flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5">
      <Icon size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="m-0 text-sm text-muted-foreground">{label}</p>
      <p className="m-0 ml-auto flex min-h-6 items-center text-base font-semibold tabular-nums text-foreground">
        {loading ? <PendingSpinner className="size-4" /> : formatGroupedInt(count)}
      </p>
    </section>
  );
}
