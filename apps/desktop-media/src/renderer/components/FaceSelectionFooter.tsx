import { X } from "lucide-react";
import type { ReactElement } from "react";
import { buttonClass } from "./ui/button-class";

interface FaceSelectionFooterProps {
  hidden: boolean;
  isDeclined: boolean;
  isDisabled: boolean;
  onToggleDecline: () => void;
  scorePercentLabel?: string;
}

export function FaceSelectionFooter({
  hidden,
  isDeclined,
  isDisabled,
  onToggleDecline,
  scorePercentLabel,
}: FaceSelectionFooterProps): ReactElement {
  if (hidden) {
    return <div className="mt-1 h-6" />;
  }

  return (
    <div className="mt-1 flex items-center justify-center gap-2 text-xs text-muted-foreground">
      <button
        type="button"
        onClick={onToggleDecline}
        disabled={isDisabled}
        className={buttonClass({ variant: "ghost", size: "iconSm", selected: isDeclined })}
        aria-label={isDeclined ? "Undo hide" : "Hide this face from row accept"}
        title={isDeclined ? "Undo hide" : "Hide this face from row accept"}
      >
        <X className="size-4" />
      </button>
      {scorePercentLabel ? <span>{scorePercentLabel}</span> : null}
    </div>
  );
}
