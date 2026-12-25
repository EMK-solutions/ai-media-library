import { type ReactElement } from "react";
const UNKNOWN_TEXT_VALUES = new Set(["unknown", "n/a", "na", "null", "undefined"]);

export type DesktopInfoFieldDisplayMode = "inline" | "stacked";

export interface DesktopInfoField {
  label: string;
  value: string | number | null | undefined;
  display?: DesktopInfoFieldDisplayMode;
}

interface DesktopInfoSectionProps {
  title: string;
  fields: DesktopInfoField[];
  defaultOpen?: boolean;
  emptyStateMessage?: string;
}

function shouldRenderValue(value: string | number | null | undefined): value is string | number {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized || UNKNOWN_TEXT_VALUES.has(normalized)) {
    return false;
  }
  return true;
}

export function DesktopInfoSection({
  title,
  fields,
  defaultOpen = false,
  emptyStateMessage = "No data available.",
}: DesktopInfoSectionProps): ReactElement {
  const visibleFields = fields.filter((field) => shouldRenderValue(field.value));
  const detailsInitialStateProps = defaultOpen ? { open: true } : {};
  return (
    <details
      className="overflow-hidden rounded-lg border border-border [&[open]>summary>.desktop-info-section-chevron]:rotate-90"
      {...detailsInitialStateProps}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 hover:bg-accent focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
        <span
          className="desktop-info-section-chevron inline-flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground transition-transform duration-200"
          aria-hidden
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path
              d="M9 6l6 6-6 6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="desktop-info-section-title min-w-0 flex-1 text-sm font-semibold text-foreground">
          {title}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {visibleFields.length}
        </span>
      </summary>
      <div className="border-t border-border px-3 py-2.5">
        {visibleFields.length > 0 ? (
          <dl className="grid gap-2">
            {visibleFields.map((field) =>
              field.display === "stacked" ? (
                <div key={field.label} className="desktop-info-field m-0">
                  <dt className="m-0 text-sm text-muted-foreground">{field.label}</dt>
                  <dd className="m-0 mt-0.5 whitespace-pre-wrap text-sm [overflow-wrap:anywhere] text-foreground">{field.value}</dd>
                </div>
              ) : (
                <div key={field.label} className="desktop-info-field m-0 flex flex-wrap items-baseline gap-1.5">
                  <dt className="m-0 text-sm text-muted-foreground">{field.label}:</dt>
                  <dd className="m-0 min-w-0 text-sm [overflow-wrap:anywhere] text-foreground">{field.value}</dd>
                </div>
              ),
            )}
          </dl>
        ) : (
          <p className="m-0 text-sm text-muted-foreground">{emptyStateMessage}</p>
        )}
      </div>
    </details>
  );
}
