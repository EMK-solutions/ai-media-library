// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { LibraryNotice } from "../../../shared/library-profile-ipc";
import { installLibraryApi, renderWithStore } from "./library-ui-test-helpers";
import { LibraryNotices } from "./LibraryNotices";
import { LIBRARY_TEXT } from "./library-text";

function setup(first: LibraryNotice[]) {
  const api = installLibraryApi();
  api.getNotices.mockResolvedValue(first);
  const listeners = new Set<() => void>();
  Object.assign(window.desktopApi, {
    onSettingsSaved: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  const view = renderWithStore(<LibraryNotices />);
  const settle = (): Promise<void> => act(async () => undefined);
  const save = async (): Promise<void> => {
    act(() => listeners.forEach((listener) => listener()));
    await settle();
  };
  return { api, listeners, settle, save, ...view };
}

const closeButton = () => screen.queryByRole("button", { name: LIBRARY_TEXT.closeMessage });

describe("LibraryNotices", () => {
  afterEach(cleanup);

  it("renders nothing without notices", async () => {
    const { api, settle, container } = setup([]);
    await settle();
    expect(api.getNotices).toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it("shows both notices, and only the one about the backup can be closed", async () => {
    const { save } = setup(["list-from-backup", "folders-not-saved"]);
    await waitFor(() => expect(screen.getAllByRole("status")).toHaveLength(2));
    expect(screen.getByText(LIBRARY_TEXT.listFromBackup)).toBeInTheDocument();
    expect(screen.getByText(LIBRARY_TEXT.foldersNotSaved)).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);

    fireEvent.click(closeButton()!);
    expect(screen.queryByText(LIBRARY_TEXT.listFromBackup)).not.toBeInTheDocument();
    expect(screen.getByText(LIBRARY_TEXT.foldersNotSaved)).toBeInTheDocument();
    expect(closeButton()).not.toBeInTheDocument();

    await save();
    expect(screen.queryByText(LIBRARY_TEXT.listFromBackup)).not.toBeInTheDocument();
  });

  it("closes the notice about damaged folders on its own", async () => {
    const { save } = setup(["list-from-backup", "folders-damaged"]);
    await waitFor(() => expect(screen.getAllByRole("status")).toHaveLength(2));

    fireEvent.click(screen.getAllByRole("button", { name: LIBRARY_TEXT.closeMessage })[1]!);
    await save();

    expect(screen.queryByText(LIBRARY_TEXT.foldersDamaged)).not.toBeInTheDocument();
    expect(screen.getByText(LIBRARY_TEXT.listFromBackup)).toBeInTheDocument();
  });

  it("shows a notice that starts after a save", async () => {
    const { api, settle, save } = setup([]);
    await settle();
    api.getNotices.mockResolvedValue(["folders-not-saved"]);

    await save();

    expect(screen.getByRole("status")).toHaveTextContent(LIBRARY_TEXT.foldersNotSaved);
  });

  it("asks again when the settings were read", async () => {
    const { api, settle, store } = setup([]);
    await settle();
    api.getNotices.mockResolvedValue(["folders-not-saved"]);

    act(() =>
      store().setState((state) => {
        state.persistedSettingsHydrated = true;
      }),
    );

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());
  });

  it("tells that the settings could not be read, until they are", async () => {
    const { settle, store, container } = setup([]);
    await settle();

    act(() => store().setState({ settingsReadFailed: true }));
    expect(screen.getByRole("status")).toHaveTextContent(LIBRARY_TEXT.settingsNotRead);
    expect(closeButton()).not.toBeInTheDocument();

    act(() => store().setState({ persistedSettingsHydrated: true }));
    await settle();
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps what it shows when a call is rejected", async () => {
    const { api, save } = setup(["folders-not-saved"]);
    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());
    api.getNotices.mockRejectedValue(new Error("gone"));

    await save();

    expect(screen.getByRole("status")).toHaveTextContent(LIBRARY_TEXT.foldersNotSaved);
  });

  it("stops listening when it unmounts", async () => {
    const { listeners, settle, unmount } = setup([]);
    await settle();
    unmount();
    expect(listeners.size).toBe(0);
  });
});
