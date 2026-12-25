import { type ReactElement } from "react";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { useDesktopPeopleGroupsTab } from "../hooks/use-desktop-people-groups-tab";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { PeopleMembershipChip } from "./people-membership-chip";
import { buttonClass } from "./ui/button-class";
import { HelpButton } from "./ui/help-button";
import { Input } from "./ui/input";
import { Notice } from "./ui/notice";
import { PageHeader } from "./ui/page-header";
import { RefreshButton } from "./ui/refresh-button";

const UI_TEXT = {
  title: "People groups",
  description:
    "Organize people into named groups. Deleting a group removes only the grouping, not person tags.",
  refreshAriaLabel: "Refresh people groups",
  helpAria: "People & faces overview",
  empty: "No groups yet. Create one from the People tab or add a group here.",
  noMembers: "No people assigned.",
  namePlaceholder: "Group name",
  create: "Create",
  editName: "Edit name",
  save: "Save",
  cancel: "Cancel",
  delete: "Delete group",
  deleteConfirm: "Delete",
} as const;

const revealOnGroupRowHover =
  "transition-opacity duration-150 max-sm:opacity-100 sm:opacity-0 sm:group-hover/groupRow:opacity-100 sm:group-focus-within/groupRow:opacity-100";

export function DesktopPeopleGroupsTab({
  onOpenPeopleModuleHelp,
}: {
  onOpenPeopleModuleHelp: () => void;
}): ReactElement {
  const {
    groups,
    membersByGroupId,
    isLoading,
    errorMessage,
    newName,
    setNewName,
    isCreating,
    editingGroupId,
    draftName,
    setDraftName,
    savingGroupId,
    pendingDeleteGroup,
    load,
    handleRemovePersonFromGroup,
    handleCreate,
    startEdit,
    cancelEdit,
    saveEdit,
    requestDelete,
    confirmDelete,
    cancelDelete,
  } = useDesktopPeopleGroupsTab();

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 md:px-8">
      <PageHeader
        title={UI_TEXT.title}
        titleAccessory={<HelpButton label={UI_TEXT.helpAria} onClick={onOpenPeopleModuleHelp} />}
        description={UI_TEXT.description}
        actions={
          <RefreshButton label={UI_TEXT.refreshAriaLabel} busy={isLoading} onClick={() => void load()} />
        }
      />

      {errorMessage ? <Notice tone="failed">{errorMessage}</Notice> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={UI_TEXT.namePlaceholder}
          className="h-8 max-w-xs"
          disabled={isCreating}
          onKeyDown={(e) => {
            if (e.key === "Enter") void handleCreate();
          }}
        />
        <button
          type="button"
          onClick={() => void handleCreate()}
          disabled={isCreating || !newName.trim()}
          className={buttonClass({ variant: "primary" })}
        >
          {isCreating ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Plus className="size-4" aria-hidden />
          )}
          {UI_TEXT.create}
        </button>
      </div>

      {groups.length === 0 && !isLoading ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          {UI_TEXT.empty}
        </div>
      ) : (
        <ul className="space-y-3">
          {groups.map((g) => {
            const members = membersByGroupId[g.id] ?? [];
            const isEditing = editingGroupId === g.id;
            const busy = savingGroupId === g.id;
            return (
              <li
                key={g.id}
                className="rounded-lg border border-border bg-card px-4 py-3"
              >
                <div className="group/groupRow">
                  <div className="flex flex-wrap items-center gap-2">
                    {isEditing ? (
                      <>
                        <Input
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          className="h-8 max-w-md flex-1"
                          autoFocus
                          disabled={busy}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveEdit(g.id);
                            if (e.key === "Escape") cancelEdit();
                          }}
                        />
                        <button
                          type="button"
                          disabled={busy || !draftName.trim()}
                          onClick={() => void saveEdit(g.id)}
                          className={buttonClass({ variant: "primary", size: "iconSm" })}
                          aria-label={UI_TEXT.save}
                          title={UI_TEXT.save}
                        >
                          {busy ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Check className="size-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={cancelEdit}
                          className={buttonClass({ variant: "ghost", size: "iconSm" })}
                          aria-label={UI_TEXT.cancel}
                          title={UI_TEXT.cancel}
                        >
                          <X className="size-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <h2 className="min-w-0 flex-1 text-sm font-semibold">{g.name}</h2>
                        <button
                          type="button"
                          onClick={() => startEdit(g)}
                          disabled={busy}
                          className={buttonClass({ variant: "ghost", size: "iconSm", className: revealOnGroupRowHover })}
                          aria-label={`${UI_TEXT.editName}: ${g.name}`}
                          title={UI_TEXT.editName}
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(g)}
                          disabled={busy}
                          className={buttonClass({ variant: "danger", size: "iconSm", className: revealOnGroupRowHover })}
                          aria-label={UI_TEXT.delete}
                          title={UI_TEXT.delete}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {members.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{UI_TEXT.noMembers}</p>
                    ) : (
                      members.map((p) => (
                        <PeopleMembershipChip
                          key={p.id}
                          label={p.label}
                          disabled={busy}
                          onRemove={() => void handleRemovePersonFromGroup(g.id, p)}
                          removeAriaLabel={`Remove ${p.label} from this group`}
                          removeTitle="Remove from group"
                        />
                      ))
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmActionDialog
        open={pendingDeleteGroup !== null}
        title={
          pendingDeleteGroup ? `Delete group ${pendingDeleteGroup.name} ?` : ""
        }
        confirmLabel={UI_TEXT.deleteConfirm}
        isBusy={pendingDeleteGroup ? savingGroupId === pendingDeleteGroup.id : false}
        emphasizeCancel
        onConfirm={() => void confirmDelete()}
        onCancel={cancelDelete}
      >
        <div className="space-y-2">
          <p>This does not delete the people in the group.</p>
          <p className="text-foreground">
            People in this group: {(pendingDeleteGroup && membersByGroupId[pendingDeleteGroup.id]?.length) ?? 0}
          </p>
        </div>
      </ConfirmActionDialog>
    </div>
  );
}
