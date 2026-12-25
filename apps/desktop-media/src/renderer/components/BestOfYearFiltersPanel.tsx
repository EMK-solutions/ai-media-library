import { type KeyboardEvent, type ReactElement, useEffect, useState } from "react";
import { X } from "lucide-react";
import type { SmartAlbumFilters } from "@emk/shared-contracts";
import type { PersonTagListMeta } from "../lib/tagged-faces-tab-visible-tags";
import { albumFilterActiveInputClasses } from "../lib/album-filter-active-styles";
import { SMART_ALBUM_AI_SEARCH_QUERY_DEBOUNCE_MS } from "../lib/smart-album-search-ui";
import { cn } from "../lib/cn";
import { buttonClass } from "./ui/button-class";
import { Input } from "./ui/input";
import { SemanticSearchPersonTagsBar } from "./semantic-search-person-tags-bar";
import { SemanticSearchPersonGroupsBar } from "./semantic-search-person-groups-bar";
import type { PersonGroupListMeta } from "../lib/semantic-search-person-groups-visible";
import {
  aestheticMinToAiRatingStars,
  aiRatingStarsToAestheticMin,
  SmartAlbumRatingFilterRow,
} from "./SmartAlbumRatingFilterRow";

export function BestOfYearFiltersPanel({
  filters,
  personTags,
  personGroups,
  selectedPersonGroupIds,
  onTogglePersonGroup,
  /** When true, hides person tags; unconfirmed-faces control lives under people groups. */
  hidePersonTags,
  onClose,
  onClear,
  onFiltersChange,
  onTogglePersonTag,
}: {
  filters: SmartAlbumFilters;
  personTags: PersonTagListMeta[];
  /** When set, shows the people-groups chip bar (separate from person tags). */
  personGroups?: PersonGroupListMeta[];
  selectedPersonGroupIds?: readonly string[];
  onTogglePersonGroup?: (groupId: string) => void;
  hidePersonTags?: boolean;
  onClose: () => void;
  onClear: () => void;
  onFiltersChange: (updater: (current: SmartAlbumFilters) => SmartAlbumFilters) => void;
  onTogglePersonTag: (tagId: string) => void;
}): ReactElement {
  const selectedPersonTagIds = filters.personTagIds ?? [];
  const selectedGroupIds = selectedPersonGroupIds ?? [];
  const includeUnconfirmedFaces = filters.includeUnconfirmedFaces === true;
  const peopleGroupOnlyLayout = hidePersonTags === true && personGroups !== undefined && onTogglePersonGroup;
  const canToggleUnconfirmed = peopleGroupOnlyLayout
    ? selectedGroupIds.length > 0
    : selectedPersonTagIds.length > 0 || selectedGroupIds.length > 0;
  const [draftQuery, setDraftQuery] = useState(() => filters.query ?? "");
  const draftTrimmed = draftQuery.trim();
  const queryCommittedTrimmed = (filters.query ?? "").trim();
  const aiPromptActive = draftTrimmed.length > 0 || queryCommittedTrimmed.length > 0;
  const showPromptClear = draftTrimmed.length > 0;

  useEffect(() => {
    setDraftQuery(filters.query ?? "");
  }, [filters.query]);

  useEffect(() => {
    const trimmed = draftQuery.trim();
    const nextCommitted = trimmed.length === 0 ? undefined : draftQuery;
    const handle = window.setTimeout(() => {
      onFiltersChange((prev) => {
        if (prev.query === nextCommitted) {
          return prev;
        }
        return { ...prev, query: nextCommitted };
      });
    }, SMART_ALBUM_AI_SEARCH_QUERY_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [draftQuery, onFiltersChange]);

  const clearAiPrompt = (): void => {
    setDraftQuery("");
    onFiltersChange((current) => ({ ...current, query: undefined }));
  };

  const handlePromptKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      clearAiPrompt();
    }
  };

  return (
    <section className="shrink-0 border-b border-border bg-card px-4 py-3">
      <div className="flex w-full min-w-0 flex-wrap items-start gap-x-3 gap-y-2">
        <div className="flex min-w-0 w-max max-w-full flex-col gap-2">
          <div className="flex w-full min-w-0 items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <Input
                value={draftQuery}
                onChange={(event) => setDraftQuery(event.target.value)}
                onKeyDown={handlePromptKeyDown}
                placeholder="AI search prompt (optional)"
                className={cn(
                  "h-8 min-w-0 w-full",
                  aiPromptActive && albumFilterActiveInputClasses,
                )}
              />
            </div>
            {showPromptClear ? (
              <button
                type="button"
                className={buttonClass({ variant: "ghost", size: "iconSm" })}
                onClick={clearAiPrompt}
                aria-label="Clear AI search prompt"
                title="Clear AI search prompt"
              >
                <X size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-y-1">
            <SmartAlbumRatingFilterRow
              label="Rating"
              value={filters.starRatingMin ?? null}
              operator={filters.starRatingOperator === "eq" ? "eq" : "gte"}
              onOperatorChange={(next) => onFiltersChange((current) => ({ ...current, starRatingOperator: next }))}
              onChange={(next) => onFiltersChange((current) => ({ ...current, starRatingMin: next ?? undefined }))}
            />
            <span className="mx-4 shrink-0 text-xs text-muted-foreground">OR</span>
            <SmartAlbumRatingFilterRow
              label="AI rating"
              value={aestheticMinToAiRatingStars(filters.aiAestheticMin)}
              operator={filters.aiAestheticOperator === "eq" ? "eq" : "gte"}
              onOperatorChange={(next) => onFiltersChange((current) => ({ ...current, aiAestheticOperator: next }))}
              onChange={(next) =>
                onFiltersChange((current) => ({
                  ...current,
                  aiAestheticMin: next ? aiRatingStarsToAestheticMin(next) : undefined,
                }))
              }
            />
          </div>
        </div>
        <div className="ml-auto flex shrink-0 gap-2">
          <button
            type="button"
            className={buttonClass()}
            onClick={onClear}
          >
            Clear filters
          </button>
          <button
            type="button"
            className={buttonClass({ variant: "ghost", size: "icon" })}
            onClick={onClose}
            aria-label="Close search inputs"
            title="Close search inputs"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-2">
        {!hidePersonTags ? (
          <SemanticSearchPersonTagsBar
            tagsMeta={personTags}
            selectedTagIds={selectedPersonTagIds}
            onToggleTag={onTogglePersonTag}
          />
        ) : null}
        {!peopleGroupOnlyLayout ? (
          <label
            className="mt-2 flex cursor-pointer items-center gap-1.5 justify-self-start text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55"
            title={!canToggleUnconfirmed ? "Select at least one person tag or people group" : undefined}
          >
            <input
              type="checkbox"
              className="cursor-pointer"
              checked={includeUnconfirmedFaces}
              disabled={!canToggleUnconfirmed}
              onChange={(event) =>
                onFiltersChange((current) => ({
                  ...current,
                  includeUnconfirmedFaces: event.target.checked,
                }))
              }
            />
            <span>Include unconfirmed similar faces</span>
          </label>
        ) : null}
        {personGroups !== undefined && onTogglePersonGroup ? (
          <SemanticSearchPersonGroupsBar
            groupsMeta={personGroups}
            selectedGroupIds={selectedGroupIds}
            maxSelected={3}
            onToggleGroup={onTogglePersonGroup}
            suppressTopDivider={hidePersonTags === true}
            warnNoGroupSelected={peopleGroupOnlyLayout && selectedGroupIds.length === 0}
            includeUnconfirmedFaces={peopleGroupOnlyLayout ? includeUnconfirmedFaces : undefined}
            onIncludeUnconfirmedFacesChange={
              peopleGroupOnlyLayout
                ? (checked) =>
                    onFiltersChange((current) => ({
                      ...current,
                      includeUnconfirmedFaces: checked,
                    }))
                : undefined
            }
            includeUnconfirmedDisabled={peopleGroupOnlyLayout ? !canToggleUnconfirmed : false}
          />
        ) : null}
      </div>
    </section>
  );
}
