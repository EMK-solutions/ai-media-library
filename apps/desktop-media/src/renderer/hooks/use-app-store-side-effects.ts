import { useEffect } from "react";
import type { DesktopStore } from "../stores/desktop-store";

export function useAppStoreSideEffects(opts: {
  store: DesktopStore;
  photoAnalysisSettingsModel: string | undefined;
  metadataPanelVisible: boolean;
  setProgressPanelCollapsed: (collapsed: boolean) => void;
  selectedModelSupportsThinking: boolean;
  aiThinkingEnabled: boolean;
}): void {
  const {
    store,
    photoAnalysisSettingsModel,
    metadataPanelVisible,
    setProgressPanelCollapsed,
    selectedModelSupportsThinking,
    aiThinkingEnabled,
  } = opts;

  useEffect(() => {
    const next = photoAnalysisSettingsModel?.trim();
    if (next && next !== store.getState().aiSelectedModel) {
      store.getState().setAiSelectedModel(next);
    }
  }, [photoAnalysisSettingsModel, store]);

  useEffect(() => {
    if (metadataPanelVisible) setProgressPanelCollapsed(false);
  }, [metadataPanelVisible, setProgressPanelCollapsed]);

  useEffect(() => {
    if (!selectedModelSupportsThinking && aiThinkingEnabled) {
      store.getState().setAiThinkingEnabled(false);
    }
  }, [selectedModelSupportsThinking, aiThinkingEnabled, store]);
}
