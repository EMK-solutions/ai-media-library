import { type ReactElement } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import {
  PEOPLE_TAGS_LIST_PAGE_SIZE,
  useDesktopPeopleTagsList,
} from "../hooks/use-desktop-people-tags-list";
import { PeopleDeleteConfirmDialog } from "./PeopleDeleteConfirmDialog";
import { PeopleDirectoryRow } from "./people-directory-row";
import { PeoplePaginationBar } from "./people-pagination-bar";
import { PeopleTagsListAddRow } from "./PeopleTagsListAddRow";
import { PeopleTagsListHeader } from "./PeopleTagsListHeader";
import { PeopleTagsNameSearchHeader } from "./people-tags-name-search-header";
import { cn } from "../lib/cn";
import { buttonClass } from "./ui/button-class";
import { dataTableClass, dataTableHeadCellClass } from "./ui/data-table";
import { Notice } from "./ui/notice";

const UI_TEXT = {
  noFilterMatches: "No people match the filter value",
  empty:
    "No person tags yet. Add people here or in Untagged faces. You can also tag a face in the photo viewer info panel.",
  colName: "Name",
  colBirthDate: "Birth date",
  colBirthDateHint: "YYYY-MM-DD",
  colTagged: "Tagged faces",
  colSimilar: "Similar faces",
  colGroups: "Groups",
  toggleBirthVisibility: "Show or hide birth dates in the table",
} as const;

export function DesktopPeopleTagsListTab({
  onOpenPeopleModuleHelp,
}: {
  onOpenPeopleModuleHelp: () => void;
}): ReactElement {
  const {
    rows,
    filteredRows,
    visibleRows,
    allGroups,
    groupsByTagId,
    isLoading,
    errorMessage,
    editingId,
    draftLabel,
    draftBirthDate,
    savingId,
    savingGroupTagId,
    peopleListPage,
    setPeopleListPage,
    nameFilter,
    setNameFilter,
    pinBusyId,
    refreshListAndLiveSimilarCounts,
    setDraftLabel,
    setDraftBirthDate,
    startEdit,
    cancelEdit,
    saveEdit,
    handleAddGroup,
    handleRemoveGroup,
    handleCreateGroupForTag,
    handleSetPinned,
    resolveSimilarDisplay,
    showSimilarColumnSpinner,
    birthDateHidden,
    toggleBirthDateHidden,
    addOpen,
    openAddRow,
    cancelAdd,
    createPerson,
    pendingDelete,
    requestDeletePerson,
    confirmDeletePerson,
    cancelDeletePerson,
  } = useDesktopPeopleTagsList();

  return (
    <div
      className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 md:px-8"
      data-testid="people-tags-list-tab"
    >
      <PeopleTagsListHeader
        isLoading={isLoading}
        onRefresh={() => void refreshListAndLiveSimilarCounts()}
        onAddPerson={openAddRow}
        onOpenPeopleModuleHelp={onOpenPeopleModuleHelp}
      />

      {errorMessage ? <Notice tone="failed">{errorMessage}</Notice> : null}

      {rows.length === 0 && !isLoading && !addOpen ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          {UI_TEXT.empty}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className={cn(dataTableClass, "min-w-[860px] table-fixed")}>
              <colgroup>
                <col className="w-[28%]" />
                <col className="w-[12rem]" />
                <col className="w-[8rem]" />
                <col className="w-[9rem]" />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <PeopleTagsNameSearchHeader
                    columnLabel={UI_TEXT.colName}
                    value={nameFilter}
                    onChange={setNameFilter}
                  />
                  <th className={dataTableHeadCellClass} title={UI_TEXT.colBirthDateHint}>
                    <div className="flex items-center gap-1.5">
                      <span>{UI_TEXT.colBirthDate}</span>
                      <span className="sr-only">{UI_TEXT.colBirthDateHint}</span>
                      <button
                        type="button"
                        onClick={toggleBirthDateHidden}
                        className={buttonClass({ variant: "ghost", size: "iconSm" })}
                        aria-label={UI_TEXT.toggleBirthVisibility}
                        title={UI_TEXT.toggleBirthVisibility}
                      >
                        {birthDateHidden ? (
                          <EyeOff className="size-4" aria-hidden />
                        ) : (
                          <Eye className="size-4" aria-hidden />
                        )}
                      </button>
                    </div>
                  </th>
                  <th className={cn(dataTableHeadCellClass, "text-right")}>{UI_TEXT.colTagged}</th>
                  <th className={cn(dataTableHeadCellClass, "text-right")}>
                    <span className="inline-flex items-center justify-end gap-2">
                      {showSimilarColumnSpinner ? (
                        <Loader2
                          className="size-4 shrink-0 animate-spin text-muted-foreground"
                          aria-hidden
                        />
                      ) : null}
                      {UI_TEXT.colSimilar}
                    </span>
                  </th>
                  <th className={dataTableHeadCellClass}>{UI_TEXT.colGroups}</th>
                </tr>
              </thead>
              <tbody>
                {addOpen ? (
                  <PeopleTagsListAddRow
                    disabled={isLoading}
                    onSave={(name, birthDate) => createPerson(name, birthDate)}
                    onCancel={cancelAdd}
                  />
                ) : null}
                {!isLoading && filteredRows.length === 0 && rows.length > 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-8 text-center text-sm text-muted-foreground"
                    >
                      {UI_TEXT.noFilterMatches}
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <PeopleDirectoryRow
                      key={row.id}
                      row={row}
                      allGroups={allGroups}
                      assignedGroups={groupsByTagId[row.id] ?? []}
                      isEditing={editingId === row.id}
                      draftLabel={draftLabel}
                      draftBirthDate={draftBirthDate}
                      isSaving={savingId === row.id}
                      isGroupBusy={savingGroupTagId === row.id}
                      similarDisplay={resolveSimilarDisplay(row)}
                      onDraftLabelChange={setDraftLabel}
                      onDraftBirthDateChange={setDraftBirthDate}
                      onStartEdit={() => startEdit(row)}
                      onCancelEdit={cancelEdit}
                      onSaveEdit={() => void saveEdit(row.id)}
                      onDelete={() => void requestDeletePerson(row)}
                      onAddGroup={(groupId) => void handleAddGroup(row.id, groupId)}
                      onRemoveGroup={(groupId) => void handleRemoveGroup(row.id, groupId)}
                      onCreateGroup={(name) => handleCreateGroupForTag(row.id, name)}
                      isPinBusy={pinBusyId === row.id}
                      onPin={() => void handleSetPinned(row.id, true)}
                      onUnpin={() => void handleSetPinned(row.id, false)}
                      birthDateHidden={birthDateHidden}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PeoplePaginationBar
            ariaLabel="People list pagination"
            currentPage={peopleListPage}
            totalItems={filteredRows.length}
            pageSize={PEOPLE_TAGS_LIST_PAGE_SIZE}
            disabled={isLoading}
            onPageChange={setPeopleListPage}
          />
        </div>
      )}
      <PeopleDeleteConfirmDialog
        open={pendingDelete !== null}
        label={pendingDelete?.label ?? ""}
        faceCount={pendingDelete?.faceCount ?? 0}
        mediaItemCount={pendingDelete?.mediaItemCount ?? 0}
        isBusy={false}
        onConfirm={() => void confirmDeletePerson()}
        onCancel={cancelDeletePerson}
      />
    </div>
  );
}
