// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createLibraryUiActions, type LibraryUiActions } from "../../actions/library-ui-actions";
import type { LibraryDialogState } from "../../stores/library-profiles-slice";
import { LIBRARY_TEXT } from "./library-text";
import { installLibraryApi, renderWithStore, testLibrary } from "./library-ui-test-helpers";
import { LibraryDialogs } from "./LibraryDialogs";

const main = testLibrary("default", "My library");
const docs = testLibrary("docs", "Documents");
const running = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `j${index}`,
    kind: "job" as const,
    label: `Job ${index + 1}`,
    state: "running" as const,
  }));

function setup() {
  const api = installLibraryApi([main, docs]);
  const onChooseFolder = vi.fn();
  const view = renderWithStore(
    <>
      <button type="button">Trigger</button>
      <LibraryDialogs onChooseFolder={onChooseFolder} />
    </>,
  );
  const actions: LibraryUiActions = createLibraryUiActions({ store: view.store(), api: window.desktopApi });
  const open = (dialog: LibraryDialogState): void => {
    screen.getByRole("button", { name: "Trigger" }).focus();
    act(() => actions.openDialog(dialog));
  };
  return { api, actions, onChooseFolder, open, ...view };
}

const dialog = () => screen.getByRole("dialog");
const button = (name: string) => within(dialog()).getByRole("button", { name });
const field = () => screen.getByRole("textbox", { name: LIBRARY_TEXT.nameLabel });

describe("LibraryDialogs", () => {
  afterEach(cleanup);

  it.each<[LibraryDialogState, string, string, string]>([
    [{ kind: "create" }, "New library", LIBRARY_TEXT.createBody, "Create and open"],
    [{ kind: "remove", library: docs }, "Remove “Documents”?", LIBRARY_TEXT.removeBody, "Remove"],
    [{ kind: "switch", library: docs, runningWork: [] }, "Open “Documents”?", "The app restarts.", "Open"],
    [{ kind: "folder-blocked", message: "Taken." }, "This folder cannot be added", "Taken.", "Choose another folder"],
  ])("shows title, body and button of %o", (state, title, body, confirm) => {
    const { open } = setup();
    open(state);
    expect(screen.getByRole("dialog", { name: title })).toHaveTextContent(body);
    expect(button(confirm)).toBeEnabled();
    // A new library starts in its name field, every other question on Cancel.
    expect(state.kind === "create" ? field() : button("Cancel")).toHaveFocus();
  });

  it.each<["rename" | "restore", string]>([
    ["rename", "Rename"],
    ["restore", "Restore"],
  ])("asks for a name to %s, with the field focused", (kind, confirm) => {
    const { open } = setup();
    open({ kind, library: docs });
    expect(screen.getByRole("dialog", { name: `${confirm} “Documents”` })).toBeInTheDocument();
    expect(field()).toHaveValue("Documents");
    expect(field()).toHaveFocus();
    expect(button(confirm)).toBeEnabled();
  });

  it("focuses the empty name field of a new library and submits with Enter", async () => {
    const { api, open } = setup();
    open({ kind: "create" });
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute("placeholder", LIBRARY_TEXT.namePlaceholder);
    fireEvent.change(field(), { target: { value: "Trips" } });
    await act(async () => {
      fireEvent.submit(field().closest("form")!);
    });
    expect(api.create).toHaveBeenCalledWith("Trips");
    expect(api.switchTo).toHaveBeenCalledWith("new", undefined);
  });

  it("shows a name problem at the field until the name changes", async () => {
    const { api, open } = setup();
    api.rename.mockResolvedValue({ ok: false, reason: "invalid-name", message: "This name is taken." });
    open({ kind: "rename", library: docs });
    await act(async () => {
      fireEvent.click(button("Rename"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("This name is taken.");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAccessibleDescription("This name is taken.");
    expect(field()).toHaveFocus();
    fireEvent.change(field(), { target: { value: "Documents 2" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field()).toHaveAttribute("aria-invalid", "false");
  });

  it("names the rule about libraries only when it is the reason", () => {
    const { open } = setup();
    open({ kind: "folder-blocked", message: "Taken." });
    expect(screen.getByRole("dialog")).toHaveTextContent("A folder can be in one library only.");
    open({ kind: "folder-blocked", message: "Later.", isForNow: true });
    expect(screen.getByRole("dialog")).not.toHaveTextContent("A folder can be in one library only.");
  });

  it("offers only Close while no folder can be added", () => {
    const { open, onChooseFolder } = setup();
    open({ kind: "folder-blocked", message: "Later.", isForNow: true });
    expect(within(dialog()).getAllByRole("button").map((entry) => entry.textContent)).toEqual(["Close"]);
    expect(button("Close")).toHaveFocus();
    fireEvent.click(button("Close"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChooseFolder).not.toHaveBeenCalled();
  });

  it("shows any other failure as an alert below the body", async () => {
    const { api, open } = setup();
    api.remove.mockResolvedValue({ ok: false, reason: "library-in-use", message: "It is in use." });
    open({ kind: "remove", library: docs });
    await act(async () => {
      fireEvent.click(button("Remove"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("It is in use.");
    expect(button("Remove")).toBeEnabled();
  });

  it("shows the first five running items and how many more there are", () => {
    const { open } = setup();
    open({ kind: "switch", library: docs, runningWork: running(7) });
    expect(within(dialog()).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Job 1",
      "Job 2",
      "Job 3",
      "Job 4",
      "Job 5",
    ]);
    expect(dialog()).toHaveTextContent("and 2 more");
    expect(button("Stop work and open")).toBeEnabled();
  });

  it("shows only the restart text and disables both buttons while the app restarts", async () => {
    const { api, open } = setup();
    api.switchTo.mockReturnValue(new Promise(() => undefined));
    open({ kind: "switch", library: docs, runningWork: [] });
    await act(async () => {
      fireEvent.click(button("Open"));
    });
    expect(screen.getByRole("status")).toHaveTextContent(LIBRARY_TEXT.restarting);
    expect(dialog()).not.toHaveTextContent(LIBRARY_TEXT.switchBody);
    expect(button("Cancel")).toBeDisabled();
    expect(button("Open")).toBeDisabled();
    expect(button("Open").querySelector(".animate-spin")).not.toBeNull();
  });

  it("chooses another folder", () => {
    const { open, onChooseFolder } = setup();
    open({ kind: "folder-blocked", message: "Taken." });
    fireEvent.click(button("Choose another folder"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChooseFolder).toHaveBeenCalledOnce();
  });

  it("returns the focus to the button that opened it after Cancel", () => {
    const { open } = setup();
    open({ kind: "rename", library: docs });
    fireEvent.click(button("Cancel"));
    expect(screen.getByRole("button", { name: "Trigger" })).toHaveFocus();
  });

  it("returns the focus also after create turned into switch", async () => {
    const { api, open } = setup();
    api.switchTo.mockResolvedValue({ ok: false, reason: "files-busy", message: "Files are being written." });
    open({ kind: "create" });
    fireEvent.change(field(), { target: { value: "Trips" } });
    await act(async () => {
      fireEvent.click(button("Create and open"));
    });
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Open “Trips”?" })).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent("Files are being written.");
    fireEvent.click(button("Cancel"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Trigger" })).toHaveFocus();
  });
});
