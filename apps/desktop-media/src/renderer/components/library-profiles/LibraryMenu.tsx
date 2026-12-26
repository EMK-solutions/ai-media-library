import { useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Plus, RotateCw, Settings } from "lucide-react";
import type { LibraryProfileSummary } from "../../../shared/library-profile-ipc";
import { useLibraryUiActions } from "../../hooks/use-library-ui-actions";
import { useMenuKeys } from "../../hooks/use-menu-keys";
import { menuContainer } from "../../lib/menu-container";
import { placeMenuAtTrigger, type MenuPlacement } from "../../lib/menu-placement";
import { useDesktopStore } from "../../stores/desktop-store";
import {
  POPOVER_MENU_ICON_SIZE,
  PopoverMenu,
  PopoverMenuItem,
  PopoverMenuRadio,
  PopoverMenuSeparator,
} from "../popover-menu";
import { Notice } from "../ui/notice";
import { LIBRARY_TEXT } from "./library-text";

/** Same as the class `w-72`. */
const MENU_WIDTH = 288;

/**
 * The menu of the library switcher. It is mounted outside the panel, which cuts its content, or inside the open sheet
 * of a narrow window (`menuContainer`).
 */
export function LibraryMenu({
  triggerRef,
  onClose,
  onOpenSettings,
}: {
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onOpenSettings: () => void;
}): ReactElement | null {
  const list = useDesktopStore((state) => state.libraryProfiles.list);
  const actions = useLibraryUiActions();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<MenuPlacement | null>(null);

  useLayoutEffect(() => {
    const place = (): void => {
      if (!triggerRef.current) return;
      setPosition(
        placeMenuAtTrigger({
          trigger: triggerRef.current.getBoundingClientRect(),
          viewport: { width: window.innerWidth, height: window.innerHeight },
          menuWidth: MENU_WIDTH,
        }),
      );
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [triggerRef]);

  useMenuKeys({ open: position !== null, menuRef, triggerRef, onClose });

  if (position === null) return null;

  /** The trigger gets the focus first, so that closing a dialog returns it there. */
  const leave = (then?: () => void): void => {
    triggerRef.current?.focus();
    onClose();
    then?.();
  };
  const choose = (library: LibraryProfileSummary): void =>
    leave(library.isOpen ? undefined : () => actions.openDialog({ kind: "switch", library, runningWork: [] }));
  const manageItem = (
    <PopoverMenuItem
      label={LIBRARY_TEXT.manage}
      icon={<Settings size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
      onClick={() =>
        leave(() => {
          actions.requestManagement();
          onOpenSettings();
        })
      }
    />
  );

  return createPortal(
    <PopoverMenu
      label={LIBRARY_TEXT.libraries}
      menuRef={menuRef}
      className="fixed z-[1000] w-72 overflow-y-auto"
      style={position}
    >
      {list.status === "loading" ? (
        <PopoverMenuItem label={LIBRARY_TEXT.loading} onClick={() => undefined} disabled />
      ) : null}
      {list.status === "failed" ? (
        <>
          <Notice tone="failed" className="mx-2 my-1 [overflow-wrap:anywhere]">
            {list.message}
          </Notice>
          <PopoverMenuItem
            label={LIBRARY_TEXT.tryAgain}
            icon={<RotateCw size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
            onClick={() => void actions.loadLibraries()}
          />
          <PopoverMenuSeparator />
          {manageItem}
        </>
      ) : null}
      {list.status === "ready" ? (
        <>
          {list.libraries
            .filter((library) => library.removedAt === null)
            .map((library) => (
              <PopoverMenuRadio
                key={library.id}
                label={library.name}
                selected={library.isOpen}
                onChoose={() => choose(library)}
              />
            ))}
          <PopoverMenuSeparator />
          <PopoverMenuItem
            label={LIBRARY_TEXT.newLibrary}
            icon={<Plus size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
            disabled={!list.canAddLibrary}
            description={list.canAddLibrary ? undefined : LIBRARY_TEXT.limit}
            onClick={() => leave(() => actions.openDialog({ kind: "create" }))}
          />
          {manageItem}
        </>
      ) : null}
    </PopoverMenu>,
    menuContainer(triggerRef.current),
  );
}
