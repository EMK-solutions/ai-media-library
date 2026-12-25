import { Loader2 } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "../../lib/cn";

export function PendingSpinner({ className }: { className?: string }): ReactElement {
  return <Loader2 className={cn("animate-spin text-muted-foreground", className)} aria-hidden="true" />;
}
