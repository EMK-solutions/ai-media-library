import type { ReactElement, ReactNode } from "react";
import { cn } from "../../lib/cn";

/** Title row of a page. It has no outer margin, the page sets it. */
export function PageHeader({
  title,
  level = 1,
  titleAccessory,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  level?: 1 | 2;
  /** Control beside the title that is not part of the heading, e.g. the help button. */
  titleAccessory?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}): ReactElement {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <Heading className="m-0 min-w-0 truncate text-base font-semibold">{title}</Heading>
          {titleAccessory}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
    </div>
  );
}
