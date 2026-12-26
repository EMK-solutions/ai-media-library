// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { LibraryProfileSummary } from "../../../shared/library-profile-ipc";
import { createLibraryUiActions } from "../../actions/library-ui-actions";
import { LibraryDialogs } from "./LibraryDialogs";
import { LibraryManagementSection } from "./LibraryManagementSection";
import { LIBRARY_TEXT } from "./library-text";
import { installLibraryApi, renderWithStore, testLibrary } from "./library-ui-test-helpers";

const main = testLibrary("default", "My library", { isOpen: false });
const docs = testLibrary("docs", "Documents", { isOpen: true });
const trips = testLibrary("trips", "Trips");
const gone = testLibrary("old", "Old", { removedAt: "2026-02-01T00:00:00.000Z" });

const scrollIntoView = vi.fn();

beforeEach(() => {
  // jsdom does not scroll.
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  cleanup();
  scrollIntoView.mockClear();
});

async function setup(libraries: LibraryProfileSummary[], canAddLibrary = true) {
  const api = installLibraryApi(libraries);
  api.list.mockResolvedValue({ ok: true, libraries, canAddLibrary });
  const view = renderWithStore(<LibraryManagementSection />);
  const actions = () => createLibraryUiActions({ store: view.store(), api: window.desktopApi });
  await act(() => actions().loadLibraries());
  const state = () => view.store().getState().libraryProfiles;
  return { api, actions, state, ...view };
}

const card = () => screen.getByText(LIBRARY_TEXT.libraries, { selector: "summary span" }).closest("details")!;
const rowOf = (name: string) => screen.getByText(name).closest("li")!;
const buttonNames = (element: HTMLElement) =>
  [...element.querySelectorAll("button")].map((button) => button.getAttribute("aria-label"));

describe("LibraryManagementSection rows", () => {
  it("offers what each library allows", async () => {
    await setup([main, docs, trips, gone]);
    expect(buttonNames(rowOf("My library"))).toEqual(["Open “My library”", "Rename “My library”"]);
    expect(buttonNames(rowOf("Documents"))).toEqual(["Rename “Documents”"]);
    expect(rowOf("Documents")).toHaveTextContent(LIBRARY_TEXT.openNow);
    expect(rowOf("Trips")).toHaveTextContent("/data/trips");
    expect(buttonNames(rowOf("Trips"))).toEqual(["Open “Trips”", "Rename “Trips”", "Remove “Trips”"]);
    expect(buttonNames(rowOf("Old"))).toEqual(["Restore “Old”"]);
    expect(screen.getByRole("heading", { name: LIBRARY_TEXT.removed })).toBeInTheDocument();
  });

  it("has no group of removed libraries without one", async () => {
    await setup([main, docs]);
    expect(screen.queryByRole("heading", { name: LIBRARY_TEXT.removed })).toBeNull();
  });

  it("asks before it opens, renames or removes, and for a new one", async () => {
    const { state, actions } = await setup([main, docs, trips]);
    const click = (label: string): void => {
      act(() => actions().closeDialog());
      fireEvent.click(within(card()).getByLabelText(label));
    };
    click("Open “Trips”");
    expect(state().dialog).toEqual({ kind: "switch", library: trips, runningWork: [] });
    click("Rename “Trips”");
    expect(state().dialog).toEqual({ kind: "rename", library: trips });
    click("Remove “Trips”");
    expect(state().dialog).toEqual({ kind: "remove", library: trips });
    act(() => actions().closeDialog());
    fireEvent.click(screen.getByText(LIBRARY_TEXT.newLibrary));
    expect(state().dialog).toEqual({ kind: "create" });
  });

  it("restores at once", async () => {
    const { api } = await setup([main, gone]);
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Restore “Old”"));
    });
    expect(api.restore).toHaveBeenCalledWith("old", undefined);
  });

  it("disables New library and Restore at the limit and says why", async () => {
    await setup([main, gone], false);
    expect(screen.getByText(LIBRARY_TEXT.newLibrary).closest("button")).toBeDisabled();
    expect(screen.getByText(LIBRARY_TEXT.limit)).toBeInTheDocument();
    expect(screen.getByLabelText("Restore “Old”")).toBeDisabled();
    expect(screen.getByLabelText("Restore “Old”")).toHaveAttribute("title", LIBRARY_TEXT.limit);
  });
});

describe("LibraryManagementSection states", () => {
  it("says that the list loads", () => {
    const api = installLibraryApi();
    api.list.mockReturnValue(new Promise(() => undefined));
    renderWithStore(<LibraryManagementSection />);
    expect(screen.getByText(LIBRARY_TEXT.loading)).toBeInTheDocument();
    expect(screen.queryByText(LIBRARY_TEXT.newLibrary)).toBeNull();
  });

  it("shows a failed list with Try again", async () => {
    const api = installLibraryApi([main]);
    api.list.mockResolvedValueOnce({ ok: false, reason: "list-unavailable", message: "Damaged list." });
    const view = renderWithStore(<LibraryManagementSection />);
    await act(() => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).loadLibraries());
    expect(card()).toHaveTextContent("Damaged list.");
    expect(screen.queryByText(LIBRARY_TEXT.newLibrary)).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByText(LIBRARY_TEXT.tryAgain));
    });
    expect(screen.getByText("My library")).toBeInTheDocument();
    expect(card()).not.toHaveTextContent("Damaged list.");
  });

  it("shows why a restore failed, unless a dialog is open", async () => {
    const { api, actions } = await setup([main, gone]);
    api.restore.mockResolvedValue({ ok: false, reason: "save-failed", message: "Disk full." });
    await act(() => actions().restoreLibrary(gone));
    expect(within(card()).getByText("Disk full.")).toBeInTheDocument();
    act(() => actions().openDialog({ kind: "create" }));
    expect(screen.queryByText("Disk full.")).toBeNull();
  });
});

describe("LibraryManagementSection focus", () => {
  const removedTrips = { ...trips, removedAt: "2026-02-01T00:00:00.000Z" };

  async function setupWithDialogs(libraries: LibraryProfileSummary[]) {
    const api = installLibraryApi(libraries);
    const view = renderWithStore(
      <>
        <LibraryManagementSection />
        <LibraryDialogs onChooseFolder={() => undefined} />
      </>,
    );
    await act(() => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).loadLibraries());
    card().open = true;
    return api;
  }
  const press = async (element: HTMLElement): Promise<void> => {
    element.focus();
    await act(async () => {
      fireEvent.click(element);
    });
  };

  it("goes to the card after a library was removed", async () => {
    const api = await setupWithDialogs([main, trips]);
    expect(document.body).toHaveFocus();
    await press(screen.getByLabelText("Remove “Trips”"));
    api.list.mockResolvedValue({ ok: true, libraries: [main, removedTrips], canAddLibrary: true });
    await press(within(screen.getByRole("dialog")).getByText(LIBRARY_TEXT.remove));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(card().querySelector("summary")).toHaveFocus();
  });

  it("goes to the card after a library was restored", async () => {
    const api = await setupWithDialogs([main, removedTrips]);
    api.list.mockResolvedValue({ ok: true, libraries: [main, trips], canAddLibrary: true });
    await press(screen.getByLabelText("Restore “Trips”"));
    expect(card().querySelector("summary")).toHaveFocus();
  });
});

describe("LibraryManagementSection management request", () => {
  async function expectShown(state: () => { managementRequested: boolean }): Promise<void> {
    await waitFor(() => expect(state().managementRequested).toBe(false));
    expect(card().open).toBe(true);
    expect(card().querySelector("summary")).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
  }

  it("opens and focuses the card when Settings is already open", async () => {
    const { state, actions } = await setup([main]);
    expect(card().open).toBe(false);
    act(() => actions().requestManagement());
    await expectShown(state);
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it("answers a request made before Settings was open", async () => {
    installLibraryApi([main]);
    function Later({ show }: { show: boolean }) {
      return show ? <LibraryManagementSection /> : null;
    }
    const view = renderWithStore(<Later show={false} />);
    const state = () => view.store().getState().libraryProfiles;
    act(() => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).requestManagement());
    view.rerender(<Later show />);
    await expectShown(state);
  });
});
