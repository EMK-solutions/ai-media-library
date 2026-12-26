import { useMemo } from "react";
import { createLibraryUiActions, type LibraryUiActions } from "../actions/library-ui-actions";
import { useDesktopStoreApi } from "../stores/desktop-store";

export function useLibraryUiActions(): LibraryUiActions {
  const store = useDesktopStoreApi();
  return useMemo(() => createLibraryUiActions({ store, api: window.desktopApi }), [store]);
}
