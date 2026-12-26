import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import { ChevronDown, LibraryBig } from "lucide-react";
import { useLibraryUiActions } from "../../hooks/use-library-ui-actions";
import { cn } from "../../lib/cn";
import { useDesktopStore } from "../../stores/desktop-store";
import { buttonClass } from "../ui/button-class";
import { LibraryMenu } from "./LibraryMenu";
import { LIBRARY_TEXT } from "./library-text";

/** With several libraries, the button shows the name. The panel sets `data-collapsible` in icons only. */
const NAMED_BUTTON_CLASS =
  "w-auto min-w-0 max-w-1/2 shrink px-1.5 group-data-[collapsible=icon]:h-auto group-data-[collapsible=icon]:w-full group-data-[collapsible=icon]:max-w-full group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-0.5 group-data-[collapsible=icon]:px-1 group-data-[collapsible=icon]:py-1";

/**
 * The button in the footer of the panel that shows and changes the open library.
 * With one library it is only an icon. The sizes are those of an entry of the panel.
 */
export function LibrarySwitcher({ onOpenSettings }: { onOpenSettings: () => void }): ReactElement {
  const list = useDesktopStore((state) => state.libraryProfiles.list);
  const actions = useLibraryUiActions();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const panelVisible = useDesktopStore((state) => state.navigationPanel.visible);
  useEffect(() => {
    if (!panelVisible) closeMenu();
  }, [closeMenu, panelVisible]);

  const libraries = list.status === "ready" ? list.libraries.filter((library) => library.removedAt === null) : [];
  const name = libraries.length > 1 ? libraries.find((library) => library.isOpen)?.name : undefined;
  const label = name === undefined ? LIBRARY_TEXT.libraries : LIBRARY_TEXT.openLibraryLabel(name);

  const toggleMenu = (): void => {
    // Another app window may have changed the list.
    if (!menuOpen) void actions.loadLibraries();
    setMenuOpen(!menuOpen);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={toggleMenu}
        className={buttonClass({
          variant: "ghost",
          size: "icon",
          className: cn(
            "text-foreground",
            name === undefined ? "group-data-[collapsible=icon]:size-10" : NAMED_BUTTON_CLASS,
          ),
        })}
      >
        <LibraryBig aria-hidden="true" className="size-4 shrink-0 group-data-[collapsible=icon]:size-6" />
        {name === undefined ? null : (
          <>
            <span className="truncate text-sm font-medium group-data-[collapsible=icon]:w-full group-data-[collapsible=icon]:text-center group-data-[collapsible=icon]:text-xs">
              {name}
            </span>
            <ChevronDown size={16} aria-hidden="true" className="shrink-0 group-data-[collapsible=icon]:hidden" />
          </>
        )}
      </button>
      {menuOpen ? (
        <LibraryMenu triggerRef={triggerRef} onClose={closeMenu} onOpenSettings={onOpenSettings} />
      ) : null}
    </>
  );
}
