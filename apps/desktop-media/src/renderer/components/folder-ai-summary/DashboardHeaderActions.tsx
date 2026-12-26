import type { ReactElement } from "react";
import { UI_TEXT } from "../../lib/ui-text";
import { CloseViewButton } from "../ui/close-view-button";
import { PageActions } from "../ui/page-actions";
import { RefreshButton } from "../ui/refresh-button";

/** The dashboard in the top bar, the same for all of its layouts. */
export function DashboardHeaderActions({
  updatedText,
  updatedHint,
  refreshing,
  onRefresh,
  onClose,
}: {
  updatedText: string | null;
  updatedHint: string;
  refreshing: boolean;
  onRefresh: () => void;
  onClose: () => void;
}): ReactElement {
  return (
    <PageActions>
      {updatedText ? (
        <span className="mr-1 text-xs text-muted-foreground" title={updatedHint}>
          {updatedText}
        </span>
      ) : null}
      <RefreshButton label={UI_TEXT.folderAiSummaryRefresh} busy={refreshing} onClick={onRefresh} />
      <CloseViewButton label={UI_TEXT.folderAiSummaryBack} onClick={onClose} />
    </PageActions>
  );
}
