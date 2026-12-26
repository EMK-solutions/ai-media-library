/** Shared by the tests of the library UI: a real store and a fake main process. */
import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import type { LibraryProfilesDesktopApi, LibraryProfileSummary } from "../../../shared/library-profile-ipc";
import { DesktopStoreProvider, useDesktopStoreApi, type DesktopStore } from "../../stores/desktop-store";

export function testLibrary(id: string, name: string, extra?: Partial<LibraryProfileSummary>): LibraryProfileSummary {
  return {
    id,
    name,
    folderPath: `/data/${id}`,
    createdAt: "2026-01-01T00:00:00.000Z",
    removedAt: null,
    isDefault: id === "default",
    isOpen: id === "default",
    ...extra,
  };
}

/** Puts a fake `libraryProfiles` on `window.desktopApi`. */
export function installLibraryApi(libraries: LibraryProfileSummary[] = [testLibrary("default", "My library")]) {
  const first = libraries[0]!;
  const api = {
    list: vi.fn<LibraryProfilesDesktopApi["list"]>(async () => ({ ok: true, libraries, canAddLibrary: true })),
    getOpenLibraryId: vi.fn<LibraryProfilesDesktopApi["getOpenLibraryId"]>(async () => "default"),
    create: vi.fn<LibraryProfilesDesktopApi["create"]>(async (name) => ({ ok: true, library: testLibrary("new", name) })),
    rename: vi.fn<LibraryProfilesDesktopApi["rename"]>(async () => ({ ok: true, library: first })),
    remove: vi.fn<LibraryProfilesDesktopApi["remove"]>(async () => ({ ok: true, library: first })),
    restore: vi.fn<LibraryProfilesDesktopApi["restore"]>(async () => ({ ok: true, library: first })),
    switchTo: vi.fn<LibraryProfilesDesktopApi["switchTo"]>(async () => ({ ok: true })),
    reopen: vi.fn<LibraryProfilesDesktopApi["reopen"]>(async () => ({ ok: true })),
    getNotices: vi.fn<LibraryProfilesDesktopApi["getNotices"]>(async () => []),
    checkFolder: vi.fn<LibraryProfilesDesktopApi["checkFolder"]>(async () => ({ ok: true })),
  };
  Object.defineProperty(window, "desktopApi", { configurable: true, value: { libraryProfiles: api } });
  return api;
}

/** `store()` is the store of the rendered tree. */
export function renderWithStore(element: ReactElement): RenderResult & { store: () => DesktopStore } {
  let store: DesktopStore | null = null;
  function Probe(): null {
    store = useDesktopStoreApi();
    return null;
  }
  const result = render(element, {
    wrapper: ({ children }) => (
      <DesktopStoreProvider>
        <Probe />
        {children}
      </DesktopStoreProvider>
    ),
  });
  return { ...result, store: () => store! };
}
