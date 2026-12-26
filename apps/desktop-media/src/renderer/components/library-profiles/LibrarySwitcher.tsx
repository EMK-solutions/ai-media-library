import { useCallback, useRef, useState, type ReactElement } from "react";
import { ChevronDown, LibraryBig } from "lucide-react";
import { useLibraryUiActions } from "../../hooks/use-library-ui-actions";
import { cn } from "../../lib/cn";
import { useDesktopStore } from "../../stores/desktop-store";
import { buttonClass } from "../ui/button-class";
import { LibraryMenu } from "./LibraryMenu";
import { LIBRARY_TEXT } from "./library-text";

/**
 * The button in the top row of the sidebar that shows and changes the open library.
 * With one library it is only an icon.
 */
export function LibrarySwitcher({
  collapsed,
  onOpenSettings,
}: {
  collapsed: boolean;
  onOpenSettings: () => void;
}): ReactElement {
  const list = useDesktopStore((state) => state.libraryProfiles.list);
  const actions = useLibraryUiActions();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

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
            "h-9 text-foreground",
            name === undefined ? "w-9" : "w-auto min-w-0 max-w-full shrink px-1.5",
            name !== undefined && collapsed && "h-auto w-full flex-col gap-0.5 px-1 py-1",
          ),
        })}
      >
        <LibraryBig size={24} aria-hidden="true" className="shrink-0" />
        {name === undefined ? null : (
          <span className={collapsed ? "w-full truncate text-center text-xs" : "truncate text-sm font-medium"}>
            {name}
          </span>
        )}
        {name === undefined || collapsed ? null : <ChevronDown size={16} aria-hidden="true" className="shrink-0" />}
      </button>
      {menuOpen ? (
        <LibraryMenu triggerRef={triggerRef} onClose={closeMenu} onOpenSettings={onOpenSettings} />
      ) : null}
    </>
  );
}
