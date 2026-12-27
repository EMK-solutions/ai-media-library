// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FACE_DETECTION_SETTINGS } from "../../shared/ipc";
import { DesktopStoreProvider } from "../stores/desktop-store";
import { DesktopFaceClusterGrid } from "./DesktopFaceClusterGrid";
import { DesktopPeopleGroupsTab } from "./DesktopPeopleGroupsTab";
import { DesktopPeopleWorkspace } from "./DesktopPeopleWorkspace";
import { PeopleTagsListHeader } from "./PeopleTagsListHeader";

const HELP = "People & faces overview";
const TAG = { id: "tag-1", label: "Alex Sample", pinned: false, taggedFaceCount: 3 };

const api = {
  getSettings: vi.fn(async () => ({ faceDetection: DEFAULT_FACE_DETECTION_SETTINGS })),
  listPersonGroups: vi.fn(async () => []),
  listPersonTags: vi.fn(async () => []),
  listPersonTagsWithFaceCounts: vi.fn(async (): Promise<unknown[]> => []),
  getEmbeddingStats: vi.fn(async () => ({ pending: 0 })),
  listFacesForPerson: vi.fn(async () => []),
  findPersonMatches: vi.fn(async () => []),
  getFaceClusters: vi.fn(async () => ({ clusters: [], totalCount: 0 })),
  getFaceClusteringStats: vi.fn(async () => null),
  runFaceClustering: vi.fn(() => new Promise(() => undefined)),
  _logToMain: vi.fn(),
};

beforeEach(() => {
  Object.defineProperty(window, "desktopApi", { value: api, configurable: true });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderTab(tab: ReactElement): void {
  render(<DesktopStoreProvider>{tab}</DesktopStoreProvider>);
}

const button = (name: string | RegExp): HTMLElement => screen.getByRole("button", { name });

function expectHelpAndNoPageTitle(onHelp: () => void): void {
  expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  fireEvent.click(button(HELP));
  expect(onHelp).toHaveBeenCalledOnce();
}

describe("actions of the people tabs", () => {
  it("People: help, Add person and Refresh", () => {
    const [onHelp, onAddPerson, onRefresh] = [vi.fn(), vi.fn(), vi.fn()];
    const props = { onAddPerson, onRefresh, onOpenPeopleModuleHelp: onHelp };
    const { rerender } = render(<PeopleTagsListHeader {...props} isLoading={false} />);
    expect(screen.getByText(/^Assigning a person tag/)).toBeVisible();
    fireEvent.click(button("Add person"));
    expect(onAddPerson).toHaveBeenCalledOnce();
    fireEvent.click(button(/^Refresh people list/));
    expect(onRefresh).toHaveBeenCalledOnce();
    expectHelpAndNoPageTitle(onHelp);

    rerender(<PeopleTagsListHeader {...props} isLoading />);
    expect(button(/^Refresh people list/)).toBeDisabled();
    expect(button("Add person")).toBeEnabled();
  });

  it("People groups: help and Refresh", async () => {
    const onHelp = vi.fn();
    renderTab(<DesktopPeopleGroupsTab onOpenPeopleModuleHelp={onHelp} />);
    expect(button("Refresh people groups")).toBeDisabled();
    await waitFor(() => expect(button("Refresh people groups")).toBeEnabled());
    expect(screen.getByText(/^Organize people into named groups/)).toBeVisible();
    fireEvent.click(button("Refresh people groups"));
    expect(api.listPersonGroups).toHaveBeenCalledTimes(2);
    expectHelpAndNoPageTitle(onHelp);
  });

  it("Tagged faces: only help and Refresh without people", async () => {
    const onHelp = vi.fn();
    renderTab(<DesktopPeopleWorkspace onOpenFacePhoto={vi.fn()} onOpenPeopleModuleHelp={onHelp} />);
    expect(button(/^Refresh person tags/)).toBeDisabled();
    await waitFor(() => expect(button(/^Refresh person tags/)).toBeEnabled());
    expect(screen.queryByRole("button", { name: "Recalculate profile" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Generate embeddings/ })).toBeNull();
    expect(screen.getByText(/^Faces assigned \(tagged\)/)).toBeVisible();
    expectHelpAndNoPageTitle(onHelp);
  });

  it("Tagged faces: the actions for a person and for faces without embeddings", async () => {
    api.listPersonTagsWithFaceCounts.mockResolvedValue([TAG]);
    api.getEmbeddingStats.mockResolvedValue({ pending: 4 });
    renderTab(<DesktopPeopleWorkspace onOpenFacePhoto={vi.fn()} onOpenPeopleModuleHelp={vi.fn()} />);
    await waitFor(() => expect(button("Recalculate profile")).toBeEnabled());
    expect(button("Generate embeddings (4)")).toBeEnabled();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("Untagged faces: help, Find groups and Refresh", async () => {
    const onHelp = vi.fn();
    renderTab(<DesktopFaceClusterGrid onOpenFacePhoto={vi.fn()} onOpenPeopleModuleHelp={onHelp} />);
    expect(button("Find groups")).toBeDisabled();
    expect(button("Refresh face groups list")).toBeDisabled();
    await waitFor(() => expect(button("Find groups")).toBeEnabled());
    expect(button("Refresh face groups list")).toBeEnabled();
    expect(screen.getByText(/^Auto-grouped faces/)).toBeVisible();
    expectHelpAndNoPageTitle(onHelp);
    fireEvent.click(button("Find groups"));
    expect(api.runFaceClustering).toHaveBeenCalledOnce();
    expect(button("Grouping...")).toBeDisabled();
    expect(button("Refresh face groups list")).toBeDisabled();
  });
});
