import type { ReactElement } from "react";
import { HelpCircle } from "lucide-react";
import { buttonClass } from "./button-class";

/** Question mark that opens a guide: small beside a heading, and `icon` between the actions of the top bar. */
export function HelpButton({
  label,
  size = "iconSm",
  onClick,
}: {
  label: string;
  size?: "icon" | "iconSm";
  onClick: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className={buttonClass({ variant: "ghost", size })}
      aria-label={label}
      title={label}
    >
      <HelpCircle className="size-4" aria-hidden="true" />
    </button>
  );
}
