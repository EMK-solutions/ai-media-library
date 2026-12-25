import type { ReactElement } from "react";
import { buttonClass } from "./ui/button-class";

interface ToolbarIconButtonProps {
  title: string;
  dataTestId?: string;
  ariaLabel?: string;
  ariaExpanded?: boolean;
  ariaPressed?: boolean;
  isActive?: boolean;
  badgeCount?: number;
  onClick: () => void;
  children: ReactElement;
}

export function ToolbarIconButton({
  title,
  dataTestId,
  ariaLabel,
  ariaExpanded,
  ariaPressed,
  isActive = false,
  badgeCount,
  onClick,
  children,
}: ToolbarIconButtonProps): ReactElement {
  return (
    <button
      type="button"
      title={title}
      {...(dataTestId ? { "data-testid": dataTestId } : {})}
      aria-label={ariaLabel ?? title}
      aria-expanded={ariaExpanded}
      aria-pressed={ariaPressed}
      className={buttonClass({ variant: "ghost", size: "icon", selected: isActive, className: "relative" })}
      onClick={onClick}
    >
      {children}
      {typeof badgeCount === "number" && badgeCount > 0 ? (
        <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-highlight px-1 text-xs font-semibold leading-none text-background">
          {badgeCount}
        </span>
      ) : null}
    </button>
  );
}
