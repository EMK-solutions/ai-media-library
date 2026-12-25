import { type ReactElement } from "react";
import type { SmartAlbumYearAreaSubView } from "@emk/shared-contracts";
import { TabList } from "../ui/tab-list";

const UI_TEXT = { label: "Album grouping" } as const;

const SUBVIEW_TABS: ReadonlyArray<{ id: SmartAlbumYearAreaSubView; label: string }> = [
  { id: "month-area", label: "Country > YYYY-MM Area" },
  { id: "year-area", label: "Country > YYYY Area" },
  { id: "year-city", label: "Country > Year > Area" },
];

export function SmartAlbumYearAreaSubviewBar({
  subView,
  onSubViewChange,
}: {
  subView: SmartAlbumYearAreaSubView;
  onSubViewChange: (next: SmartAlbumYearAreaSubView) => void;
}): ReactElement {
  return (
    <TabList
      label={UI_TEXT.label}
      tabs={SUBVIEW_TABS}
      activeId={subView}
      onChange={(next) => {
        if (next !== subView) onSubViewChange(next);
      }}
    />
  );
}
