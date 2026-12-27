import type { ReactElement, ReactNode } from "react";
import { cn } from "../../lib/cn";

/** Heading inside a page or a dialog. The title of the page itself is in the top bar. It has no outer margin. */
export function PageHeader({
  title,
  titleAccessory,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  /** Control beside the title that is not part of the heading, e.g. the help button. */
  titleAccessory?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="m-0 min-w-0 truncate text-base font-semibold">{title}</h2>
          {titleAccessory}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
    </div>
  );
}
