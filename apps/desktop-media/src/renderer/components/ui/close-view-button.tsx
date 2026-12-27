import type { ReactElement } from "react";
import { X } from "lucide-react";
import { buttonClass } from "./button-class";

/** Last action in the top bar of a view that lies on top of another page. */
export function CloseViewButton({ label, onClick }: { label: string; onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className={buttonClass({ variant: "ghost", size: "icon" })}
      aria-label={label}
      title={label}
    >
      <X size={16} aria-hidden="true" />
    </button>
  );
}
