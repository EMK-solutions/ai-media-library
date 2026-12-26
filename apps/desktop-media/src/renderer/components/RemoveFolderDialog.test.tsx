// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ForgetFolderRecordsResult } from "../../shared/folder-records-ipc";
import { createRemoveFolderActions } from "../actions/remove-folder-actions";
import { fakeFolderRecords, refusedForWork } from "../actions/remove-folder-test-helpers";
import { UI_TEXT } from "../lib/ui-text";
import { renderWithStore } from "./library-profiles/library-ui-test-helpers";
import { RemoveFolderDialog } from "./RemoveFolderDialog";

const PHOTOS = "/photos";

async function openDialog(itemCount = 12_345) {
  const api = fakeFolderRecords(itemCount);
  Object.defineProperty(window, "desktopApi", { configurable: true, value: { folderRecords: api.folderRecords } });
  const view = renderWithStore(<RemoveFolderDialog />);
  const store = view.store();
  act(() => store.getState().setLibraryRoots([PHOTOS]));
  await act(() => createRemoveFolderActions({ store, api: window.desktopApi }).requestRemoveFolder(PHOTOS));
  return { ...api, store };
}

const dialog = () => screen.getByRole("dialog", { name: "Remove “/photos”?" });
const button = (name: string) => within(dialog()).getByRole("button", { name });
const checkbox = () => within(dialog()).getByRole("checkbox");
const icon = () => dialog().querySelector("svg")!;

async function confirm(name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(button(name));
  });
}

describe("RemoveFolderDialog", () => {
  afterEach(cleanup);

  it("asks with the choice off and Cancel focused", async () => {
    await openDialog();
    expect(dialog()).toHaveTextContent("The files stay on your disk.");
    expect(checkbox()).not.toBeChecked();
    expect(checkbox()).toHaveAccessibleName(
      `Also delete what the app knows about its ${(12_345).toLocaleString()} files`,
    );
    expect(dialog()).not.toHaveTextContent(UI_TEXT.removeFolderWarning);
    expect(button("Cancel")).toHaveFocus();
    expect(button("Remove")).not.toHaveClass("text-destructive");
    expect(icon()).toHaveClass("lucide-folder-minus");
    expect(icon()).toHaveClass("text-primary");
  });

  it("says file for one file", async () => {
    await openDialog(1);
    expect(checkbox()).toHaveAccessibleName("Also delete what the app knows about its 1 file");
  });

  it("shows no number when a stopped deletion left no file", async () => {
    const { store } = await openDialog();
    act(() =>
      store.setState((state) => {
        state.removeFolderDialog!.itemCount = 0;
      }),
    );
    expect(checkbox()).toHaveAccessibleName("Also delete what the app knows about its files");
  });

  it("warns only while the choice is on", async () => {
    await openDialog();
    // A click on the text, because the label belongs to the checkbox.
    fireEvent.click(screen.getByText(/^Also delete/));
    expect(checkbox()).toBeChecked();
    expect(checkbox()).toHaveAccessibleDescription(UI_TEXT.removeFolderWarning);
    expect(button("Remove and delete")).toHaveClass("text-destructive");
    expect(icon()).not.toHaveClass("lucide-folder-minus");
    expect(icon()).toHaveClass("text-destructive");

    fireEvent.click(checkbox());
    expect(dialog()).not.toHaveTextContent(UI_TEXT.removeFolderWarning);
    expect(button("Remove")).not.toHaveClass("text-destructive");
  });

  it("removes the folder without deleting when the choice is off", async () => {
    const { folderRecords, store } = await openDialog();
    await confirm("Remove");
    expect(folderRecords.forget).not.toHaveBeenCalled();
    expect(store.getState().libraryRoots).toEqual([]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes with Cancel and changes nothing", async () => {
    const { folderRecords, store } = await openDialog();
    fireEvent.click(checkbox());
    fireEvent.click(button("Cancel"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(folderRecords.forget).not.toHaveBeenCalled();
    expect(store.getState().libraryRoots).toEqual([PHOTOS]);
  });

  it("lists the running work and says that it stops", async () => {
    const { folderRecords } = await openDialog();
    folderRecords.forget.mockResolvedValue(refusedForWork(7));
    fireEvent.click(checkbox());
    await confirm("Remove and delete");
    expect(within(dialog()).getAllByRole("listitem")).toHaveLength(5);
    expect(dialog()).toHaveTextContent("and 2 more");
    expect(button("Stop work and delete")).toBeEnabled();
    expect(button("Stop work and delete")).toHaveClass("text-destructive");
  });

  it("shows only the progress while it deletes", async () => {
    const { folderRecords, sendProgress, store } = await openDialog();
    let finish: (result: ForgetFolderRecordsResult) => void = () => undefined;
    folderRecords.forget.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    fireEvent.click(checkbox());
    await confirm("Remove and delete");
    expect(screen.getByRole("status")).toHaveTextContent("Stopping running work…");
    expect(within(dialog()).queryByRole("checkbox")).toBeNull();
    expect(dialog()).not.toHaveTextContent(UI_TEXT.removeFolderBody);
    expect(button("Cancel")).toBeDisabled();
    expect(button("Remove and delete")).toBeDisabled();

    act(() => sendProgress(1_200, 12_000));
    expect(dialog()).toHaveTextContent(`Deleting ${(1_200).toLocaleString()} of ${(12_000).toLocaleString()}`);
    expect(screen.getByRole("progressbar", { name: "Deleting" })).toHaveAttribute("aria-valuenow", "10");

    await act(async () => finish({ ok: true, itemCount: 12_000 }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().libraryRoots).toEqual([]);
  });

  it("reads out why the deletion failed and allows another try", async () => {
    const { folderRecords, store } = await openDialog();
    folderRecords.forget.mockResolvedValue({ ok: false, reason: "failed", message: "It could not be deleted." });
    fireEvent.click(checkbox());
    await confirm("Remove and delete");
    expect(screen.getByRole("alert")).toHaveTextContent("It could not be deleted.");
    expect(checkbox()).toBeChecked();
    expect(button("Remove and delete")).toBeEnabled();
    expect(button("Cancel")).toHaveFocus();
    expect(store.getState().libraryRoots).toEqual([PHOTOS]);
  });
});
