// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { installLibraryApi, testLibrary } from "../library-profiles/library-ui-test-helpers";
import { installNarrowWindow, installWideWindow, pressCtrlB, renderInPanel, sheet } from "./app-frame-test-helpers";
import { AppPanelFooter } from "./AppPanelFooter";

const main = testLibrary("default", "My library");
const docs = testLibrary("docs", "Documents");

describe("AppPanelFooter", () => {
  beforeEach(installWideWindow);
  afterEach(cleanup);

  it.each([
    ["one library", [main], "Libraries"],
    ["several libraries", [main, docs], "Library: My library"],
  ])("shows Settings and the library button with %s", (_name, libraries, label) => {
    installLibraryApi(libraries);
    renderInPanel({
      footer: <AppPanelFooter settingsActive={false} onOpenSettings={vi.fn()} />,
      initialState: {
        libraryProfiles: {
          list: { status: "ready", libraries, canAddLibrary: true },
          dialog: null,
          nameDraft: "",
          error: null,
          busy: null,
          managementRequested: false,
        },
      },
    });
    const settings = within(screen.getByRole("navigation", { name: "App" })).getByRole("link", { name: "Settings" });
    expect(settings).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
  });

  it("closes the sheet of a narrow window for Manage libraries, also while Settings is open", async () => {
    installNarrowWindow();
    installLibraryApi([main]);
    const onOpenSettings = vi.fn();
    renderInPanel({
      activePath: "/settings",
      footer: <AppPanelFooter settingsActive onOpenSettings={onOpenSettings} />,
    });
    pressCtrlB();
    expect(sheet()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Libraries" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Manage libraries" }));
    expect(onOpenSettings).toHaveBeenCalledOnce();
    expect(sheet()).toBeNull();
  });

  it("marks Settings while it is the open page", () => {
    installLibraryApi();
    renderInPanel({
      activePath: "/settings",
      footer: <AppPanelFooter settingsActive onOpenSettings={vi.fn()} />,
    });
    const settings = screen.getByRole("link", { name: "Settings" });
    expect(settings).toHaveAttribute("aria-current", "page");
    expect(settings).toHaveAttribute("data-active", "true");
    expect(screen.getAllByRole("link").filter((link) => link.hasAttribute("aria-current"))).toEqual([settings]);
  });
});
