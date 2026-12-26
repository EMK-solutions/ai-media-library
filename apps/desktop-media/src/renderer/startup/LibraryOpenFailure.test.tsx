// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import type { LibraryProfileSummary, SwitchLibraryResult } from "../../shared/library-profile-ipc";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import {
  installLibraryApi,
  renderWithStore,
  testLibrary,
} from "../components/library-profiles/library-ui-test-helpers";
import { createLibraryUiActions } from "../actions/library-ui-actions";
import { LibraryOpenFailure } from "./LibraryOpenFailure";

const failed = testLibrary("default", "My library");
const documents = testLibrary("documents", "Documents");
const trips = testLibrary("trips", "Trips", { removedAt: "2026-02-01T00:00:00.000Z" });

async function show(libraries: LibraryProfileSummary[], error = "file is not a database") {
  const api = installLibraryApi(libraries);
  const view = renderWithStore(<LibraryOpenFailure error={error} />);
  await act(() => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).loadLibraries());
  return { api, ...view };
}

const buttonNames = (): string[] => screen.getAllByRole("button").map((button) => button.textContent ?? "");
const tryAgain = (): HTMLElement => screen.getByRole("button", { name: "Try again" });

describe("LibraryOpenFailure", () => {
  afterEach(cleanup);

  it("names the library when there are two, and offers the other one", async () => {
    await show([failed, documents, trips]);
    expect(screen.getByRole("dialog", { name: "Could not open the library “My library”" })).toHaveAttribute(
      "aria-modal",
      "true",
    );
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("file is not a database");
    expect(buttonNames()).toEqual(["Try again", "Open “Documents”"]);
  });

  it("gives no name with one library, also beside a removed one", async () => {
    await show([failed, trips]);
    expect(screen.getByRole("dialog", { name: "Could not open the library" })).toBeInTheDocument();
    expect(buttonNames()).toEqual(["Try again"]);
  });

  it("shows the folder of the library when the reason lacks it", async () => {
    await show([failed]);
    expect(screen.getByText("/data/default")).toBeInTheDocument();
  });

  it("does not repeat a folder that the reason contains", async () => {
    await show([failed], "The database file is missing: /data/default/desktop-media.db.");
    expect(screen.queryByText("/data/default")).not.toBeInTheDocument();
  });

  it("can try again while the list is loading", async () => {
    const api = installLibraryApi();
    renderWithStore(<LibraryOpenFailure error="disk full" />);
    expect(buttonNames()).toEqual(["Try again"]);
    await act(async () => void fireEvent.click(tryAgain()));
    expect(api.reopen).toHaveBeenCalledOnce();
  });

  it("can try again when the list cannot be read", async () => {
    const api = installLibraryApi();
    api.list.mockResolvedValue({ ok: false, reason: "list-unavailable", message: "damaged" });
    const view = renderWithStore(<LibraryOpenFailure error="The list of libraries could not be read." />);
    await act(() => createLibraryUiActions({ store: view.store(), api: window.desktopApi }).loadLibraries());
    expect(buttonNames()).toEqual(["Try again"]);
    await act(async () => void fireEvent.click(tryAgain()));
    expect(api.reopen).toHaveBeenCalledOnce();
  });

  it("sends one request and disables every button until the app is gone", async () => {
    const { api } = await show([failed, documents]);
    const open = screen.getByRole("button", { name: "Open “Documents”" });
    await act(async () => {
      fireEvent.click(open);
      fireEvent.click(open);
      fireEvent.click(tryAgain());
    });
    expect(api.switchTo).toHaveBeenCalledExactlyOnceWith("documents", { stopRunningWork: true });
    expect(api.reopen).not.toHaveBeenCalled();
    for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(LIBRARY_TEXT.restarting);
  });

  it("shows a refusal and enables the buttons again", async () => {
    const { api } = await show([failed, documents]);
    let answer: (result: SwitchLibraryResult) => void = () => undefined;
    api.switchTo.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const open = screen.getByRole("button", { name: "Open “Documents”" });
    // A browser takes the focus from a disabled button, jsdom does not. So it starts on the body.
    screen.getByRole("dialog").blur();
    await act(async () => void fireEvent.click(open));
    await act(async () => answer({ ok: false, reason: "cannot-open", message: "The database file is missing." }));
    expect(screen.getByRole("alert")).toHaveTextContent("The database file is missing.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    for (const button of screen.getAllByRole("button")) expect(button).toBeEnabled();
    expect(tryAgain()).toHaveFocus();
  });

  it("takes the focus and keeps Tab inside", async () => {
    await show([failed, documents]);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(tryAgain()).toHaveFocus();
    fireEvent.keyDown(tryAgain(), { key: "Tab", shiftKey: true });
    expect(screen.getByRole("button", { name: "Open “Documents”" })).toHaveFocus();
  });
});
