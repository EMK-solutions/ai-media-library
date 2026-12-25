import { cn } from "../../lib/cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "default" | "sm" | "icon" | "iconSm";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "border-transparent bg-primary text-primary-foreground hover:bg-primary/85",
  secondary: "border-border bg-transparent text-foreground hover:bg-accent",
  ghost: "border-transparent bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
  danger: "border-destructive bg-transparent text-destructive hover:bg-destructive/15",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  default: "h-8 px-3 py-0",
  sm: "h-7 px-2.5 py-0 text-xs",
  icon: "size-8 p-0",
  iconSm: "size-6 p-0",
};

/** Classes of a `<button>`. `selected` is the "on" look of a toggle. One `primary` button per screen. */
export function buttonClass(options?: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  selected?: boolean;
  className?: string;
}): string {
  const { variant = "secondary", size = "default", selected = false, className } = options ?? {};
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border text-sm font-medium shadow-none transition-colors",
    VARIANT_CLASS[variant],
    SIZE_CLASS[size],
    selected && "border-transparent bg-tint text-primary hover:bg-tint hover:text-primary",
    className,
  );
}
