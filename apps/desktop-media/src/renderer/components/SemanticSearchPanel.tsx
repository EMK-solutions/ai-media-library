import {
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import { X } from "lucide-react";
import { passesAiImageSearchSimilarityGate } from "../lib/ai-search-similarity-gate";
import { cn } from "../lib/cn";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore, useDesktopStoreApi } from "../stores/desktop-store";
import type { SemanticSearchScope, SemanticSearchSignalMode } from "@emk/media-store";
import type { DesktopPersonTagWithFaceCount } from "../../shared/ipc";
import type { PersonTagListMeta } from "../lib/tagged-faces-tab-visible-tags";
import { SemanticSearchMediaKindControl } from "./semantic-search-media-kind";
import { SemanticSearchPersonTagsBar } from "./semantic-search-person-tags-bar";
import { buttonClass } from "./ui/button-class";

interface SemanticSearchPanelProps {
  onSearch: () => void;
}

const optionLabelClass =
  "flex shrink-0 cursor-pointer select-none items-center gap-1.5 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55";

export function SemanticSearchPanel({
  onSearch,
}: SemanticSearchPanelProps): ReactElement {
  const store = useDesktopStoreApi();
  const semanticQuery = useDesktopStore((s) => s.semanticQuery);
  const semanticResults = useDesktopStore((s) => s.semanticResults);
  const semanticSearching = useDesktopStore((s) => s.semanticSearching);
  const semanticStatus = useDesktopStore((s) => s.semanticStatus);
  const hideVlm = useDesktopStore((s) => s.aiImageSearchSettings.hideResultsBelowVlmSimilarity);
  const hideDesc = useDesktopStore(
    (s) => s.aiImageSearchSettings.hideResultsBelowDescriptionSimilarity,
  );
  const experimentalAdvancedSearch = useDesktopStore(
    (s) => s.aiImageSearchSettings.keywordMatchReranking,
  );
  const semanticSearchScope = useDesktopStore((s) => s.semanticSearchScope);
  const semanticPersonTagIds = useDesktopStore((s) => s.semanticPersonTagIds);
  const semanticIncludeUnconfirmedFaces = useDesktopStore((s) => s.semanticIncludeUnconfirmedFaces);
  const semanticTranslateToEnglish = useDesktopStore((s) => s.semanticTranslateToEnglish);
  const semanticSearchSignalMode = useDesktopStore((s) => s.semanticSearchSignalMode);
  const semanticMediaKind = useDesktopStore((s) => s.semanticMediaKind);
  const selectedFolder = useDesktopStore((s) => s.selectedFolder);
  const semanticPanelOpen = useDesktopStore((s) => s.semanticPanelOpen);

  const [personTagsWithCounts, setPersonTagsWithCounts] = useState<DesktopPersonTagWithFaceCount[]>(
    [],
  );

  useEffect(() => {
    if (!semanticPanelOpen) {
      return;
    }
    void window.desktopApi.listPersonTagsWithFaceCounts().then(setPersonTagsWithCounts);
  }, [semanticPanelOpen]);

  const tagsMeta = useMemo((): PersonTagListMeta[] => {
    return personTagsWithCounts.map((tag) => ({
      id: tag.id,
      label: tag.label,
      pinned: tag.pinned,
      taggedFaceCount: tag.taggedFaceCount,
    }));
  }, [personTagsWithCounts]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter" && !semanticSearching && semanticQuery.trim()) {
      event.preventDefault();
      onSearch();
    }
  };

  const handleScopeChange = (scope: SemanticSearchScope): void => {
    store.getState().setSemanticSearchScope(scope);
  };

  const togglePersonTag = (tagId: string): void => {
    const current = semanticPersonTagIds;
    const next = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    store.getState().setSemanticPersonTagIds(next);
  };

  const hasFolderScope = semanticSearchScope !== "global";

  const effectiveSearchSignalMode = experimentalAdvancedSearch
    ? semanticSearchSignalMode
    : "hybrid";

  const shownResultsCount = useMemo(
    () =>
      semanticResults.filter((r) =>
        passesAiImageSearchSimilarityGate(r, hideVlm, hideDesc, effectiveSearchSignalMode),
      ).length,
    [semanticResults, hideVlm, hideDesc, effectiveSearchSignalMode],
  );

  const statusLabel =
    semanticSearching
      ? semanticStatus
      : semanticResults.length > 0
        ? `Found ${shownResultsCount} result(s)`
        : semanticStatus;

  return (
    <section className="shrink-0 border-b border-border bg-card px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-sm font-semibold">{UI_TEXT.semanticPanelTitle}</h2>
        <div className="analysis-header-actions flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{statusLabel}</span>
          <button
            type="button"
            className={buttonClass({ variant: "ghost", size: "iconSm" })}
            title={UI_TEXT.semanticClose}
            aria-label={UI_TEXT.semanticClose}
            onClick={() => store.getState().setSemanticPanelOpen(false)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-col gap-3">
        <div className="flex w-full flex-nowrap items-center gap-2">
          <input
            value={semanticQuery}
            onChange={(event) => store.getState().setSemanticQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={UI_TEXT.semanticSearchPlaceholder}
            className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
          />
          <div className="relative flex shrink-0 gap-2">
            <button
              type="button"
              className={buttonClass({ variant: "primary" })}
              onClick={onSearch}
              disabled={semanticSearching || !semanticQuery.trim()}
            >
              {UI_TEXT.semanticSearch}
            </button>
            <button
              type="button"
              className={buttonClass()}
              onClick={() => {
                store.setState((s) => {
                  s.semanticResults = [];
                  s.semanticStatus = null;
                });
              }}
              disabled={semanticResults.length === 0}
            >
              {UI_TEXT.semanticClear}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-start gap-x-8 gap-y-2">
          <SemanticSearchMediaKindControl
            value={semanticMediaKind}
            onChange={(kind) => store.getState().setSemanticMediaKind(kind)}
          />
          <div
            className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
            role="radiogroup"
            aria-labelledby="semantic-search-scope-label"
          >
            <span id="semantic-search-scope-label" className="shrink-0 text-sm text-muted-foreground">
              Scope
            </span>
            <label className={optionLabelClass}>
              <input
                type="radio"
                className="cursor-pointer"
                name="semantic-scope"
                value="global"
                checked={semanticSearchScope === "global"}
                onChange={() => handleScopeChange("global")}
              />
              Global
            </label>
            <label
              className={optionLabelClass}
              title={!selectedFolder ? "Select a folder first" : undefined}
            >
              <input
                type="radio"
                className="cursor-pointer"
                name="semantic-scope"
                value="selected"
                checked={semanticSearchScope === "selected"}
                disabled={!selectedFolder}
                onChange={() => handleScopeChange("selected")}
              />
              Selected folder
            </label>
            <label
              className={optionLabelClass}
              title={!selectedFolder ? "Select a folder first" : undefined}
            >
              <input
                type="radio"
                className="cursor-pointer"
                name="semantic-scope"
                value="recursive"
                checked={semanticSearchScope === "recursive"}
                disabled={!selectedFolder}
                onChange={() => handleScopeChange("recursive")}
              />
              Selected folder with sub-folders
            </label>
          </div>


          <label className={optionLabelClass}>
            <input
              type="checkbox"
              className="cursor-pointer"
              checked={semanticTranslateToEnglish}
              onChange={(e) => store.getState().setSemanticTranslateToEnglish(e.target.checked)}
            />
            <span>Translate to English</span>
            <span
              className="inline-flex size-5 items-center justify-center rounded-full border border-border text-xs text-muted-foreground"
              title="Applies to photo visual search. Spoken words and descriptions are matched in the language you type."
              aria-label="Applies to photo visual search. Spoken words and descriptions are matched in the language you type."
            >
              ?
            </span>
          </label>

          {experimentalAdvancedSearch ? (
            <>

              <label className="flex shrink-0 items-center gap-2 text-sm">
                <span className="shrink-0 text-muted-foreground">{UI_TEXT.semanticSearchSignalModeLabel}</span>
                <select
                  className="h-7 max-w-[11.5rem] cursor-pointer rounded-md border border-input bg-background px-2 text-sm"
                  aria-label={UI_TEXT.semanticSearchSignalModeLabel}
                  value={semanticSearchSignalMode}
                  onChange={(e) =>
                    store.getState().setSemanticSearchSignalMode(e.target.value as SemanticSearchSignalMode)
                  }
                >
                  <option value="hybrid">{UI_TEXT.semanticSearchSignalHybrid}</option>
                  <option value="vlm-only">{UI_TEXT.semanticSearchSignalVlmOnly}</option>
                  <option value="description-only">{UI_TEXT.semanticSearchSignalDescriptionOnly}</option>
                </select>
              </label>
            </>
          ) : null}
        </div>

        <SemanticSearchPersonTagsBar
          tagsMeta={tagsMeta}
          selectedTagIds={semanticPersonTagIds}
          onToggleTag={togglePersonTag}
        />

        <label
          className={cn(optionLabelClass, "self-start")}
          title={semanticPersonTagIds.length === 0 ? "Select at least one person tag" : undefined}
        >
          <input
            type="checkbox"
            className="cursor-pointer"
            checked={semanticIncludeUnconfirmedFaces}
            disabled={semanticPersonTagIds.length === 0}
            onChange={(e) =>
              store.getState().setSemanticIncludeUnconfirmedFaces(e.target.checked)
            }
          />
          <span>Include unconfirmed similar faces</span>
        </label>
      </div>
    </section>
  );
}
