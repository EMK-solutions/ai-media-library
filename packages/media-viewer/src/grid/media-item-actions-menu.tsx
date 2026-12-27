"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { placeMenuAtTrigger } from "../menu-placement";

interface ActionItem {
  id: string;
  label: string;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  disabled?: boolean;
  onSelect?: () => void;
  closeOnSelect?: boolean;
}

interface MediaItemActionsMenuProps {
  actions: ActionItem[];
  buttonTitle?: string;
  onOpenChange?: (open: boolean) => void;
  renderContent?: (context: { closeMenu: () => void }) => ReactNode;
  /** The largest height of the menu when `renderContent` can make it higher than its actions. */
  maxContentHeight?: number;
}

const MENU_MIN_WIDTH = 220;
/** Line of text with the padding of `styles.item`. */
const ITEM_HEIGHT = 33;
/** Padding and border of `styles.menu`. */
const MENU_FRAME_HEIGHT = 14;

const styles: Record<string, CSSProperties> = {
  wrap: {
    position: "relative",
    display: "inline-flex",
  },
  button: {
    border: "none",
    borderRadius: 6,
    width: 32,
    height: 32,
    padding: 0,
    background: "hsl(var(--sidebar-background, 222.2 47.4% 11.2%) / 0.75)",
    color: "hsl(var(--foreground, 220 13% 91%))",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  menu: {
    position: "fixed",
    minWidth: MENU_MIN_WIDTH,
    boxSizing: "border-box",
    overflowY: "auto",
    padding: 6,
    borderRadius: 8,
    border: "1px solid hsl(var(--border, 215.3 25% 26.7%))",
    background: "hsl(var(--popover, 222.2 47.4% 11.2%))",
    boxShadow: "0 4px 12px hsl(var(--sidebar-background, 228.6 84% 4.9%) / 0.5)",
    zIndex: 1000,
  },
  item: {
    width: "100%",
    border: "none",
    background: "transparent",
    color: "hsl(var(--popover-foreground, 214.3 31.8% 91.4%))",
    textAlign: "left",
    padding: "6px 10px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 14,
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  itemLabel: {
    flex: "1 1 auto",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  itemTrailingIcon: {
    flex: "0 0 auto",
    display: "inline-flex",
    alignItems: "center",
    color: "hsl(var(--muted-foreground, 212.7 26.8% 83.9%))",
  },
  itemHover: {
    background: "hsl(var(--accent, 217.2 32.6% 17.5%))",
  },
  itemDisabled: {
    opacity: 0.5,
    cursor: "not-allowed",
  },
};

function ArrowRightIcon(): ReactElement {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M6 3.5L10.5 8L6 12.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MediaItemActionsMenu({
  actions,
  buttonTitle = "Open media item actions",
  onOpenChange,
  renderContent,
  maxContentHeight = 0,
}: MediaItemActionsMenuProps): ReactElement | null {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const openUpwardsRef = useRef<boolean | undefined>(undefined);
  const [menuPosition, setMenuPosition] = useState<CSSProperties | null>(null);

  const setOpenAndNotify = (next: boolean): void => {
    setOpen(next);
    onOpenChange?.(next);
  };

  /** The direction is chosen when the menu opens, so that it does not jump while the page scrolls or its content grows. */
  const updateMenuPosition = (): void => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const rect = root.getBoundingClientRect();
    const { top, bottom, maxHeight } = placeMenuAtTrigger({
      trigger: rect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      menuWidth: MENU_MIN_WIDTH,
      menuHeight: Math.max(actions.length * ITEM_HEIGHT + MENU_FRAME_HEIGHT, maxContentHeight),
      openUpwards: openUpwardsRef.current,
    });
    openUpwardsRef.current = bottom !== undefined;
    setMenuPosition({ top, bottom, maxHeight, right: Math.max(8, window.innerWidth - rect.right) });
  };

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    openUpwardsRef.current = undefined;
    updateMenuPosition();
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      if (menuRef.current || rootRef.current) {
        setOpenAndNotify(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenAndNotify(false);
      }
    };

    const handleReposition = () => updateMenuPosition();

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open]);

  if (actions.length === 0 && !renderContent) {
    return null;
  }

  return (
    <div
      ref={rootRef}
      style={styles.wrap}
      onClick={(event) => {
        event.stopPropagation();
      }}
    >
      <button
        type="button"
        style={styles.button}
        title={buttonTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpenAndNotify(!open)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
          <circle cx="8" cy="3" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="8" cy="13" r="1.5" />
        </svg>
      </button>
      {open && menuPosition
        ? createPortal(
            <div
              ref={menuRef}
              style={{ ...styles.menu, ...menuPosition }}
              role="menu"
              onClick={(event) => {
                event.stopPropagation();
              }}
            >
              {actions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  role="menuitem"
                  style={{
                    ...styles.item,
                    ...(action.disabled ? styles.itemDisabled : {}),
                  }}
                  disabled={action.disabled}
                  onMouseEnter={(event) => {
                    if (!action.disabled) {
                      Object.assign(event.currentTarget.style, styles.itemHover);
                    }
                  }}
                  onMouseLeave={(event) => {
                    event.currentTarget.style.background = styles.item.background as string;
                  }}
                  onClick={() => {
                    if (!action.disabled) {
                      action.onSelect?.();
                    }
                    if (action.closeOnSelect !== false) {
                      setOpenAndNotify(false);
                    }
                  }}
                >
                  {action.icon ? <span aria-hidden="true">{action.icon}</span> : null}
                  <span style={styles.itemLabel}>{action.label}</span>
                  {action.trailingIcon ? (
                    <span style={styles.itemTrailingIcon}>{action.trailingIcon}</span>
                  ) : null}
                </button>
              ))}
              {renderContent?.({ closeMenu: () => setOpenAndNotify(false) })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export { ArrowRightIcon as MediaItemActionsMenuArrowRightIcon };
