import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { placeMenuAtTrigger, type MenuPlacement } from "@emk/media-viewer";
import { Loader2, Plus } from "lucide-react";
import type { DesktopPersonGroup } from "../../shared/ipc";
import { PeopleMembershipChip } from "./people-membership-chip";
import { buttonClass } from "./ui/button-class";
import { Input } from "./ui/input";

const UI_TEXT = {
  addGroupAria: "Add group",
  filterPlaceholder: "Search or pick…",
  createNew: "New group…",
  newNamePlaceholder: "New group name",
  confirmNewAria: "Create and assign group",
} as const;

/** Same as the class `w-64`. */
const POPUP_WIDTH = 256;
/** Frame, search field and its margin. */
const POPUP_HEAD_HEIGHT = 58;
/** Row of the list with its gap. */
const POPUP_ROW_HEIGHT = 34;
/** Same as the class `max-h-48`. */
const POPUP_LIST_MAX_HEIGHT = 192;

export function PeopleDirectoryGroupCell({
  assignedGroups,
  allGroups,
  isBusy,
  addButtonRevealClassName = "",
  onRemoveGroup,
  onAddGroup,
  onCreateGroup,
}: {
  assignedGroups: DesktopPersonGroup[];
  allGroups: DesktopPersonGroup[];
  isBusy: boolean;
  /** Tailwind classes to reveal the + button on row hover (desktop). */
  addButtonRevealClassName?: string;
  onRemoveGroup: (groupId: string) => void;
  onAddGroup: (groupId: string) => void;
  onCreateGroup: (name: string) => Promise<void>;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [creatingNew, setCreatingNew] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [isSavingNew, setIsSavingNew] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const openUpwardsRef = useRef<boolean | undefined>(undefined);
  const [popupPosition, setPopupPosition] = useState<MenuPlacement | null>(null);

  const assignedIds = useMemo(() => new Set(assignedGroups.map((g) => g.id)), [assignedGroups]);

  const selectable = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return allGroups
      .filter((g) => !assignedIds.has(g.id))
      .filter((g) => (q ? g.name.toLowerCase().includes(q) : true))
      .slice(0, 50);
  }, [allGroups, assignedIds, filter]);

  // The unfiltered list and the row "New group…", because typing only makes the list shorter.
  const popupHeight =
    POPUP_HEAD_HEIGHT +
    Math.min(POPUP_LIST_MAX_HEIGHT, (allGroups.length - assignedIds.size + 1) * POPUP_ROW_HEIGHT);

  /** The direction is chosen when the picker opens, so that it does not jump later. */
  const updatePopupPosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const placement = placeMenuAtTrigger({
      trigger: rect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      menuWidth: POPUP_WIDTH,
      menuHeight: popupHeight,
      openUpwards: openUpwardsRef.current,
    });
    openUpwardsRef.current = placement.bottom !== undefined;
    setPopupPosition(placement);
  }, [popupHeight]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      const el = rootRef.current;
      const popup = popupRef.current;
      const target = event.target as Node;
      if (el && !el.contains(target) && popup && !popup.contains(target)) {
        setOpen(false);
        setCreatingNew(false);
        setFilter("");
        setDraftName("");
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (!open) {
      openUpwardsRef.current = undefined;
      return;
    }
    updatePopupPosition();
    window.addEventListener("resize", updatePopupPosition);
    window.addEventListener("scroll", updatePopupPosition, true);
    return () => {
      window.removeEventListener("resize", updatePopupPosition);
      window.removeEventListener("scroll", updatePopupPosition, true);
    };
  }, [open, updatePopupPosition]);

  const submitNew = async (): Promise<void> => {
    const trimmed = draftName.trim();
    if (!trimmed || isSavingNew) return;
    setIsSavingNew(true);
    try {
      await onCreateGroup(trimmed);
      setCreatingNew(false);
      setDraftName("");
      setOpen(false);
      setFilter("");
    } finally {
      setIsSavingNew(false);
    }
  };

  return (
    <div ref={rootRef} className="relative flex flex-wrap items-center gap-1.5">
      {assignedGroups.map((g) => (
        <PeopleMembershipChip
          key={g.id}
          label={g.name}
          disabled={isBusy}
          onRemove={() => onRemoveGroup(g.id)}
          removeAriaLabel={`Remove group ${g.name}`}
        />
      ))}

      <div className="relative inline-flex">
        <button
          type="button"
          ref={buttonRef}
          disabled={isBusy}
          onClick={() => {
            setOpen((v) => {
              const next = !v;
              if (next) {
                setFilter("");
                setDraftName("");
                setCreatingNew(allGroups.length === 0);
              } else {
                setCreatingNew(false);
                setFilter("");
                setDraftName("");
              }
              return next;
            });
          }}
          className={buttonClass({ variant: "ghost", size: "iconSm", className: addButtonRevealClassName })}
          aria-label={UI_TEXT.addGroupAria}
          title={UI_TEXT.addGroupAria}
        >
          <Plus className="size-4" aria-hidden />
        </button>

        {open && popupPosition
          ? createPortal(
          <div
            ref={popupRef}
            className="fixed z-50 w-64 overflow-y-auto rounded-lg border border-border bg-popover p-2 shadow-lg"
            style={popupPosition}
          >
            {creatingNew ? (
              <div className="flex items-center gap-1">
                <Input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={UI_TEXT.newNamePlaceholder}
                  className="h-8 flex-1"
                  autoFocus
                  disabled={isSavingNew}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitNew();
                    if (e.key === "Escape") {
                      setCreatingNew(false);
                      setDraftName("");
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={isSavingNew || !draftName.trim()}
                  onClick={() => void submitNew()}
                  className={buttonClass({ variant: "primary", size: "icon" })}
                  aria-label={UI_TEXT.confirmNewAria}
                  title={UI_TEXT.confirmNewAria}
                >
                  {isSavingNew ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Plus className="size-4" aria-hidden />
                  )}
                </button>
              </div>
            ) : (
              <>
                <Input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={UI_TEXT.filterPlaceholder}
                  className="mb-2 h-8"
                  autoFocus
                />
                <ul className="max-h-48 space-y-0.5 overflow-y-auto text-sm">
                  {selectable.map((g) => (
                    <li key={g.id}>
                      <button
                        type="button"
                        className="w-full border-0 px-2 py-1.5 text-left focus-visible:-outline-offset-2"
                        onClick={() => {
                          onAddGroup(g.id);
                          setOpen(false);
                          setFilter("");
                        }}
                      >
                        {g.name}
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      className="w-full border-0 px-2 py-1.5 text-left font-medium text-primary focus-visible:-outline-offset-2"
                      onClick={() => {
                        setCreatingNew(true);
                        setDraftName(filter.trim());
                        setFilter("");
                      }}
                    >
                      {UI_TEXT.createNew}
                    </button>
                  </li>
                </ul>
              </>
            )}
          </div>,
          document.body,
        )
          : null}
      </div>

    </div>
  );
}
