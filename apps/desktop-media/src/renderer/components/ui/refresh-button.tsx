import type { ReactElement } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { buttonClass } from "./button-class";

/** Refresh button in the title row of a page. It turns while `busy`. */
export function RefreshButton({
  label,
  busy,
  disabled = busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={buttonClass({ variant: "ghost", size: "icon" })}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}
