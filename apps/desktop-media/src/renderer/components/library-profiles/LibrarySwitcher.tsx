import { useCallback, useRef, useState, type ReactElement } from "react";
import { ChevronDown, LibraryBig } from "lucide-react";
import { useLibraryUiActions } from "../../hooks/use-library-ui-actions";
import { cn } from "../../lib/cn";
import { useDesktopStore } from "../../stores/desktop-store";
import { buttonClass } from "../ui/button-class";
import { LibraryMenu } from "./LibraryMenu";
import { LIBRARY_TEXT } from "./library-text";

type Placement = "header" | "footer";

/** Classes of the parts of the button. `named` is true with several libraries. */
function partClasses(placement: Placement, named: boolean, collapsed: boolean) {
  if (placement === "header") {
    return {
      button: cn(
        "h-9 text-foreground",
        named ? "w-auto min-w-0 max-w-full shrink px-1.5" : "w-9",
        named && collapsed && "h-auto w-full flex-col gap-0.5 px-1 py-1",
      ),
      icon: "size-6 shrink-0",
      name: collapsed ? "w-full truncate text-center text-xs" : "truncate text-sm font-medium",
      arrow: collapsed ? null : "shrink-0",
    };
  }
  // The panel sets `data-collapsible`. The sizes are those of an entry of the panel.
  return {
    button: cn(
      "text-foreground",
      named
        ? "w-auto min-w-0 max-w-1/2 shrink px-1.5 group-data-[collapsible=icon]:h-auto group-data-[collapsible=icon]:w-full group-data-[collapsible=icon]:max-w-full group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-0.5 group-data-[collapsible=icon]:px-1 group-data-[collapsible=icon]:py-1"
        : "group-data-[collapsible=icon]:size-10",
    ),
    icon: "size-4 shrink-0 group-data-[collapsible=icon]:size-6",
    name: "truncate text-sm font-medium group-data-[collapsible=icon]:w-full group-data-[collapsible=icon]:text-center group-data-[collapsible=icon]:text-xs",
    arrow: "shrink-0 group-data-[collapsible=icon]:hidden",
  };
}

/**
 * The button of the sidebar that shows and changes the open library.
 * With one library it is only an icon.
 */
export function LibrarySwitcher({
  collapsed,
  placement = "header",
  onOpenSettings,
}: {
  /** Only for the header. In the footer the panel itself says it. */
  collapsed: boolean;
  placement?: Placement;
  onOpenSettings: () => void;
}): ReactElement {
  const list = useDesktopStore((state) => state.libraryProfiles.list);
  const actions = useLibraryUiActions();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const libraries = list.status === "ready" ? list.libraries.filter((library) => library.removedAt === null) : [];
  const name = libraries.length > 1 ? libraries.find((library) => library.isOpen)?.name : undefined;
  const classes = partClasses(placement, name !== undefined, collapsed);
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
          className: classes.button,
        })}
      >
        <LibraryBig aria-hidden="true" className={classes.icon} />
        {name === undefined ? null : (
          <>
            <span className={classes.name}>{name}</span>
            {classes.arrow === null ? null : <ChevronDown size={16} aria-hidden="true" className={classes.arrow} />}
          </>
        )}
      </button>
      {menuOpen ? (
        <LibraryMenu triggerRef={triggerRef} onClose={closeMenu} onOpenSettings={onOpenSettings} />
      ) : null}
    </>
  );
}
