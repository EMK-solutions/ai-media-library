/**
 * Small copies of the desktop classes (`components/ui/` there), because this package cannot import from the app.
 * Internal, not exported from `index.ts`.
 */
const buttonBaseClass =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border text-sm font-medium shadow-none transition-colors";

export const iconButtonClass = `${buttonBaseClass} size-8 border-transparent bg-transparent p-0 text-muted-foreground hover:bg-accent hover:text-foreground`;
export const smallGhostIconButtonClass = `${buttonBaseClass} size-6 border-transparent bg-transparent p-0 text-muted-foreground hover:bg-accent hover:text-foreground`;
export const secondaryButtonClass = `${buttonBaseClass} h-8 border-border bg-transparent px-3 py-0 text-foreground hover:bg-accent`;
/** The main action. */
export const primaryButtonClass = `${buttonBaseClass} h-8 border-transparent bg-primary px-3 py-0 text-primary-foreground hover:bg-primary/85`;
export const selectedButtonClass = `${buttonBaseClass} h-8 border-transparent bg-tint px-3 py-0 text-primary hover:bg-tint`;
/** Add `selectedToggleClass` or `quietToggleClass`. */
export const smallToggleClass = `${buttonBaseClass} h-6 px-2 py-0 text-xs`;
export const smallIconToggleClass = `${buttonBaseClass} size-6 p-0`;
export const selectedToggleClass = "border-transparent bg-tint text-primary hover:bg-tint";
export const quietToggleClass = "border-border bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground";
export const pageTitleClass = "m-0 min-w-0 truncate text-base font-semibold";
