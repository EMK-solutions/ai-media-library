import type { ReactElement } from "react";
import type { ImageEditSuggestionsPagination } from "./image-edit-suggestions-types";
import { iconButtonClass } from "./ui-classes";

const UI_TEXT = {
  previousPage: "Previous page",
  nextPage: "Next page",
} as const;

function ChevronLeftIcon(): ReactElement {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15 18l-6-6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronRightIcon(): ReactElement {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9 6l6 6-6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HeaderPagination({
  page,
  pageSize,
  total,
  onPageChange,
}: ImageEditSuggestionsPagination): ReactElement {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const normalizedPage = Math.min(Math.max(1, page), pageCount);

  return (
    <nav
      className="flex items-center gap-1 whitespace-nowrap text-sm text-muted-foreground"
      aria-label="Image edit suggestions pages"
    >
      <span>{`Page ${normalizedPage} of ${pageCount}`}</span>
      <button
        type="button"
        className={iconButtonClass}
        disabled={normalizedPage <= 1}
        onClick={() => onPageChange(normalizedPage - 1)}
        title={UI_TEXT.previousPage}
        aria-label={UI_TEXT.previousPage}
      >
        <ChevronLeftIcon />
      </button>
      <button
        type="button"
        className={iconButtonClass}
        disabled={normalizedPage >= pageCount}
        onClick={() => onPageChange(normalizedPage + 1)}
        title={UI_TEXT.nextPage}
        aria-label={UI_TEXT.nextPage}
      >
        <ChevronRightIcon />
      </button>
    </nav>
  );
}

/** Sticky row above the photos. Not rendered without a toggle, a summary and pages. */
export function ImageEditSuggestionsHeader({
  summary,
  pagination,
  includeSubfoldersToggle,
}: {
  summary: string | null;
  pagination?: ImageEditSuggestionsPagination;
  includeSubfoldersToggle?: {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
  };
}): ReactElement | null {
  const hasPages = pagination !== undefined && pagination.total > 0;
  if (!includeSubfoldersToggle && !summary && !hasPages) return null;
  return (
    <header className="sticky top-0 z-10 flex min-h-12 items-center gap-4 border-b border-border bg-background px-4 py-2">
      {includeSubfoldersToggle ? (
        <label className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={includeSubfoldersToggle.checked}
            onChange={(event) => includeSubfoldersToggle.onChange(event.currentTarget.checked)}
          />
          <span>{includeSubfoldersToggle.label}</span>
        </label>
      ) : null}
      {summary ? <p className="m-0 min-w-0 truncate text-sm text-muted-foreground">{summary}</p> : null}
      {hasPages ? (
        <div className="ml-auto shrink-0">
          <HeaderPagination {...pagination} />
        </div>
      ) : null}
    </header>
  );
}
