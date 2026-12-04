import { useEffect, useState } from "react";
import type { SummaryCardDetailLevel, SummaryDetailCardId } from "../../shared/ipc";
import { useDesktopStore, useDesktopStoreApi } from "../stores/desktop-store";

export function useSummaryCardDetailLevel(cardId: SummaryDetailCardId): {
  savedLevel: SummaryCardDetailLevel;
  visibleLevel: SummaryCardDetailLevel;
  setVisibleLevel: (level: SummaryCardDetailLevel) => void;
  saveLevel: (level: SummaryCardDetailLevel) => void;
} {
  const savedLevel = useDesktopStore(
    (state) => state.folderScanningSettings.summaryCardDetailLevelByCard[cardId] ?? "summary",
  );
  const store = useDesktopStoreApi();
  const [visibleLevel, setVisibleLevel] = useState<SummaryCardDetailLevel>(savedLevel);

  useEffect(() => {
    setVisibleLevel(savedLevel);
  }, [savedLevel]);

  const saveLevel = (level: SummaryCardDetailLevel): void => {
    const current = store.getState().folderScanningSettings.summaryCardDetailLevelByCard;
    store.getState().updateFolderScanningSetting("summaryCardDetailLevelByCard", {
      ...current,
      [cardId]: level,
    });
  };

  return { savedLevel, visibleLevel, setVisibleLevel, saveLevel };
}
