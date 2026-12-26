// @vitest-environment jsdom

import { useEffect, useState, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppShell, DEFAULT_SIDEBAR_PREFERENCES } from "@emk/app-nav";
import { buildAppPanelProfile } from "../../lib/app-panel-profile";
import { DesktopStoreProvider, useDesktopStoreApi, type DesktopStore } from "../../stores/desktop-store";
import {
  clearSpeechMenuDownload,
  requestSpeechMenuDownload,
} from "../folder-ai-summary/speech-menu-download-host";
import { installNarrowWindow, pressCtrlB, sheet } from "./app-frame-test-helpers";
import { PanelSheetGuard } from "./PanelSheetGuard";

const reported = vi.fn<(open: boolean) => void>();
const mounted = vi.fn<() => void>();
let store: DesktopStore;

function Dialog(): ReactElement {
  useEffect(() => mounted(), []);
  return <input aria-label="Dialog input" />;
}

/** The guard in a real panel, and a dialog that shows like the ones of `DesktopAppFrame`. */
function Frame(): ReactElement {
  store = useDesktopStoreApi();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [report] = useState(() => (open: boolean) => {
    reported(open);
    setSheetOpen(open);
  });
  return (
    <>
      <AppShell
        storagePrefix="test"
        initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}
        writePreferences={() => undefined}
        activePath="/people"
        profile={buildAppPanelProfile({
          hasLibraryFolders: true,
          foldersContent: null,
          albumsContent: null,
          onAddLibraryFolder: () => undefined,
          onCreateAlbum: () => undefined,
        })}
      >
        <PanelSheetGuard onSheetOpenChange={report} />
      </AppShell>
      {sheetOpen ? null : <Dialog />}
    </>
  );
}

const askLibraryDialog = (): void =>
  act(() => store.setState((state) => void (state.libraryProfiles.dialog = { kind: "create" })));

const askDownload = (): void =>
  act(() =>
    requestSpeechMenuDownload({
      speechMissing: true,
      offerTextEmbed: false,
      excludeTextEmbedByDefault: false,
      onConfirm: () => undefined,
    }),
  );

const input = (): HTMLElement | null => screen.queryByRole("textbox", { name: "Dialog input" });

describe("PanelSheetGuard", () => {
  beforeEach(() => {
    installNarrowWindow();
    reported.mockClear();
    mounted.mockClear();
    render(
      <DesktopStoreProvider>
        <Frame />
      </DesktopStoreProvider>,
    );
  });
  afterEach(() => {
    act(clearSpeechMenuDownload);
    cleanup();
  });

  it("reports the sheet when it opens and closes", () => {
    pressCtrlB();
    expect(sheet()).not.toBeNull();
    expect(input()).toBeNull();
    pressCtrlB();
    expect(sheet()).toBeNull();
    expect(input()).toBeInTheDocument();
    expect(reported.mock.calls).toEqual([[false], [true], [false]]);
  });

  it.each([
    ["a dialog of the store", askLibraryDialog],
    ["the model question", askDownload],
  ])("closes the sheet for %s and reports it only then", (_name, ask) => {
    pressCtrlB();
    ask();
    expect(sheet()).toBeNull();
    expect(input()).toBeInTheDocument();
    expect(reported.mock.calls.at(-1)).toEqual([false]);
  });

  it("keeps an open dialog and its input when Ctrl+B is pressed", () => {
    askLibraryDialog();
    mounted.mockClear();
    const before = input()!;
    fireEvent.change(before, { target: { value: "Trips" } });
    pressCtrlB();
    expect(sheet()).toBeNull();
    expect(input()).toBe(before);
    expect(before).toHaveValue("Trips");
    expect(mounted).not.toHaveBeenCalled();
    expect(reported).not.toHaveBeenCalledWith(true);
  });

  it("lets the sheet open again after the dialog", () => {
    askLibraryDialog();
    pressCtrlB();
    act(() => store.setState((state) => void (state.libraryProfiles.dialog = null)));
    expect(sheet()).toBeNull();
    pressCtrlB();
    expect(sheet()).not.toBeNull();
  });
});
