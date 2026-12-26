import {
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { useDismissPopover } from "./use-dismiss-popover";

/** Used by the toolbar itself, so that leaving the page also closes its menus. */
export function useMainPaneMenus(): {
  actionsMenuOpen: boolean;
  setActionsMenuOpen: Dispatch<SetStateAction<boolean>>;
  quickFiltersMenuOpen: boolean;
  setQuickFiltersMenuOpen: Dispatch<SetStateAction<boolean>>;
  actionsMenuWrapRef: RefObject<HTMLDivElement | null>;
  quickFiltersMenuWrapRef: RefObject<HTMLDivElement | null>;
} {
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [quickFiltersMenuOpen, setQuickFiltersMenuOpen] = useState(false);
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const quickFiltersMenuWrapRef = useRef<HTMLDivElement | null>(null);

  useDismissPopover({
    open: actionsMenuOpen,
    wrapRef: actionsMenuWrapRef,
    onClose: () => setActionsMenuOpen(false),
  });
  useDismissPopover({
    open: quickFiltersMenuOpen,
    wrapRef: quickFiltersMenuWrapRef,
    onClose: () => setQuickFiltersMenuOpen(false),
  });

  return {
    actionsMenuOpen,
    setActionsMenuOpen,
    quickFiltersMenuOpen,
    setQuickFiltersMenuOpen,
    actionsMenuWrapRef,
    quickFiltersMenuWrapRef,
  };
}
