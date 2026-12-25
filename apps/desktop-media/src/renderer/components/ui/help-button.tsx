import type { ReactElement } from "react";
import { HelpCircle } from "lucide-react";
import { buttonClass } from "./button-class";

/** Question mark beside a page title. */
export function HelpButton({ label, onClick }: { label: string; onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className={buttonClass({ variant: "ghost", size: "iconSm" })}
      aria-label={label}
      title={label}
    >
      <HelpCircle className="size-4" aria-hidden="true" />
    </button>
  );
}
