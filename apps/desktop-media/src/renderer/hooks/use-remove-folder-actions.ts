import { useMemo } from "react";
import { createRemoveFolderActions, type RemoveFolderActions } from "../actions/remove-folder-actions";
import { useDesktopStoreApi } from "../stores/desktop-store";

export function useRemoveFolderActions(): RemoveFolderActions {
  const store = useDesktopStoreApi();
  return useMemo(() => createRemoveFolderActions({ store, api: window.desktopApi }), [store]);
}
