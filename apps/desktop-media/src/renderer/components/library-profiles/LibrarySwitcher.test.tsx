// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { LibraryProfileSummary } from "../../../shared/library-profile-ipc";
import { createLibraryUiActions } from "../../actions/library-ui-actions";
import { LIBRARY_TEXT } from "./library-text";
import { installLibraryApi, renderWithStore, testLibrary } from "./library-ui-test-helpers";
import { LibrarySwitcher } from "./LibrarySwitcher";

const main = testLibrary("default", "My library");
const docs = testLibrary("docs", "Documents");
const gone = testLibrary("old", "Old", { removedAt: "2026-02-01T00:00:00.000Z" });

async function setup(libraries: LibraryProfileSummary[], options: { collapsed?: boolean; load?: boolean } = {}) {
  const api = installLibraryApi(libraries);
  const onOpenSettings = vi.fn();
  const view = renderWithStore(
    <LibrarySwitcher collapsed={options.collapsed ?? false} onOpenSettings={onOpenSettings} />,
  );
  const load = () => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).loadLibraries();
  if (options.load !== false) await waitFor(load);
  return { api, onOpenSettings, ...view };
}

const trigger = () => screen.getByRole("button", { name: /^Librar/ });
const itemNames = () =>
  [...screen.getByRole("menu").querySelectorAll('[role^="menuitem"]')].map((item) => item.textContent);

describe.each([false, true])("LibrarySwitcher button (collapsed: %s)", (collapsed) => {
  afterEach(cleanup);

  const expectIconOnly = (): void => {
    expect(trigger()).toHaveAccessibleName("Libraries");
    expect(trigger()).toHaveAttribute("title", "Libraries");
    expect(trigger()).toHaveTextContent(/^$/);
  };

  it("is only an icon while the list loads", async () => {
    await setup([main], { collapsed, load: false });
    expectIconOnly();
    expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("is only an icon when the list failed", async () => {
    const api = installLibraryApi([main]);
    api.list.mockResolvedValue({ ok: false, reason: "list-unavailable", message: "Damaged list." });
    const view = renderWithStore(<LibrarySwitcher collapsed={collapsed} onOpenSettings={vi.fn()} />);
    await waitFor(() => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).loadLibraries());
    expectIconOnly();
  });

  it("is only an icon with one library, also next to a removed one", async () => {
    await setup([main], { collapsed });
    expectIconOnly();
    cleanup();
    await setup([main, gone], { collapsed });
    expectIconOnly();
  });

  it("shows the name of the open one with two libraries", async () => {
    await setup([main, docs], { collapsed });
    expect(trigger()).toHaveAccessibleName("Library: My library");
    expect(trigger()).toHaveAttribute("title", "Library: My library");
    expect(trigger()).toHaveTextContent("My library");
    // The chevron only when the sidebar is expanded.
    expect(trigger().querySelectorAll("svg")).toHaveLength(collapsed ? 1 : 2);
  });
});

describe("LibrarySwitcher in the footer", () => {
  afterEach(cleanup);

  const setupFooter = async (libraries: LibraryProfileSummary[]): Promise<void> => {
    installLibraryApi(libraries);
    const view = renderWithStore(<LibrarySwitcher placement="footer" collapsed={false} onOpenSettings={vi.fn()} />);
    await waitFor(() => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).loadLibraries());
  };

  it("is an icon in the size of its neighbours with one library", async () => {
    await setupFooter([main]);
    expect(trigger()).toHaveAccessibleName("Libraries");
    expect(trigger()).toHaveTextContent(/^$/);
    expect(trigger().querySelectorAll("svg")).toHaveLength(1);
    expect(trigger().querySelector("svg")).toHaveClass("size-4", "group-data-[collapsible=icon]:size-6");
  });

  it("shows the cut name in at most half of the row with two, and below the icon in icons only", async () => {
    await setupFooter([main, docs]);
    expect(trigger()).toHaveAccessibleName("Library: My library");
    expect(trigger()).toHaveClass("max-w-1/2", "group-data-[collapsible=icon]:flex-col");
    expect(screen.getByText("My library")).toHaveClass("truncate");
    const [, arrow] = trigger().querySelectorAll("svg");
    expect(arrow).toHaveClass("group-data-[collapsible=icon]:hidden");
  });
});

describe("LibrarySwitcher menu", () => {
  afterEach(cleanup);

  it("lists the libraries in order, without removed ones, and marks the open one", async () => {
    const { api } = await setup([main, gone, docs]);
    api.list.mockClear();
    fireEvent.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(api.list).toHaveBeenCalledOnce();
    expect(itemNames()).toEqual(["My library", "Documents", "New library", "Manage libraries"]);
    expect(screen.getByRole("menuitemradio", { name: "My library" })).toBeChecked();
    expect(screen.getByRole("menuitemradio", { name: "Documents" })).not.toBeChecked();
    expect(screen.getByRole("menuitemradio", { name: "My library" })).toHaveFocus();
  });

  it("opens above a button at the bottom of the window", async () => {
    await setup([main]);
    trigger().getBoundingClientRect = () => new DOMRect(12, window.innerHeight - 40, 32, 32);
    fireEvent.click(trigger());
    const menu = screen.getByRole("menu");
    expect(menu.style.bottom).toBe("44px");
    expect(menu.style.top).toBe("");
    expect(menu.style.maxHeight).toBe(`${window.innerHeight - 52}px`);
    expect(menu).toHaveAttribute("data-state", "open");
  });

  it("asks before it opens another library, with the focus back on the button", async () => {
    const { store } = await setup([main, docs]);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Documents" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger()).toHaveFocus();
    expect(store().getState().libraryProfiles.dialog).toEqual({ kind: "switch", library: docs, runningWork: [] });
  });

  it("only closes on a click on the open library", async () => {
    const { store } = await setup([main, docs]);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitemradio", { name: "My library" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(store().getState().libraryProfiles.dialog).toBeNull();
  });

  it("opens the create dialog", async () => {
    const { store } = await setup([main]);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitem", { name: "New library" }));
    expect(store().getState().libraryProfiles.dialog).toEqual({ kind: "create" });
  });

  it("opens Settings for Manage libraries", async () => {
    const { store, onOpenSettings } = await setup([main]);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitem", { name: "Manage libraries" }));
    expect(onOpenSettings).toHaveBeenCalledOnce();
    expect(store().getState().libraryProfiles.managementRequested).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes with a second click on the button", async () => {
    await setup([main]);
    fireEvent.click(trigger());
    fireEvent.pointerDown(trigger());
    fireEvent.click(trigger());
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("disables New library at the limit and says why", async () => {
    const { api } = await setup([main]);
    api.list.mockResolvedValue({ ok: true, libraries: [main], canAddLibrary: false });
    fireEvent.click(trigger());
    await waitFor(() => expect(screen.getByRole("menuitem", { name: /New library/ })).toBeDisabled());
    expect(screen.getByRole("menuitem", { name: /New library/ })).toHaveTextContent(LIBRARY_TEXT.limit);
  });

  it("shows a disabled item while loading", async () => {
    const api = installLibraryApi();
    api.list.mockReturnValue(new Promise(() => undefined));
    renderWithStore(<LibrarySwitcher collapsed={false} onOpenSettings={vi.fn()} />);
    fireEvent.click(trigger());
    expect(itemNames()).toEqual(["Loading…"]);
    expect(screen.getByRole("menuitem", { name: "Loading…" })).toBeDisabled();
    expect(screen.getByRole("menu")).toHaveFocus();
  });

  it("shows the failure with Try again and without New library", async () => {
    const { api } = await setup([main], { load: false });
    api.list.mockResolvedValueOnce({ ok: false, reason: "list-unavailable", message: "Damaged list." });
    fireEvent.click(trigger());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Damaged list."));
    expect(itemNames()).toEqual(["Try again", "Manage libraries"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("menuitemradio", { name: "My library" })).toBeInTheDocument());
  });
});
