/** Shared by the tests of the navigation panel. */
import type { ReactNode } from "react";
import { AppShell, DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "@emk/app-nav";
import { render, type RenderResult } from "@testing-library/react";
import { buildAppPanelProfile } from "../../lib/app-panel-profile";
import { DesktopStoreProvider, type DesktopStoreState } from "../../stores/desktop-store";

/** jsdom has no `matchMedia`. Its window is 1024px wide. */
export function installWideWindow(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

export function panel(): HTMLElement {
  return document.querySelector<HTMLElement>("[data-panel-visible]")!;
}

export function isPanelVisible(): boolean {
  return panel().dataset.panelVisible === "true";
}

/** The content in a real panel, both entries unfolded. */
export function renderInPanel(input: {
  foldersContent?: ReactNode;
  albumsContent?: ReactNode;
  footer?: ReactNode;
  preferences?: Partial<SidebarPreferences>;
  initialState?: Partial<DesktopStoreState>;
  activePath?: string;
}): RenderResult {
  return render(
    <DesktopStoreProvider initialState={input.initialState}>
      <AppShell
        storagePrefix="test"
        initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...input.preferences }}
        writePreferences={() => undefined}
        activePath={input.activePath ?? "/people"}
        profile={buildAppPanelProfile({
          hasLibraryFolders: true,
          foldersContent: input.foldersContent,
          albumsContent: input.albumsContent,
          onAddLibraryFolder: () => undefined,
          onCreateAlbum: () => undefined,
        })}
        sectionState={{
          readExpanded: () => undefined,
          writeExpanded: () => undefined,
          readContentExpanded: () => true,
        }}
        sidebarFooter={input.footer}
      >
        <p>The page</p>
      </AppShell>
    </DesktopStoreProvider>,
  );
}
