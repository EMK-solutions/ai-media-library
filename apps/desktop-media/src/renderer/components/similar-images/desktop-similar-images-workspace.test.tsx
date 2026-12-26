// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopStoreProvider, useDesktopStoreApi } from "../../stores/desktop-store";
import { DesktopSimilarImagesWorkspace } from "./desktop-similar-images-workspace";

function Workspace({ onClose }: { onClose: () => void }): ReactElement {
  return (
    <DesktopSimilarImagesWorkspace
      store={useDesktopStoreApi()}
      session={{ sourcePath: "/photos/a.jpg", minSimilarity: 0.9 }}
      currentPage={0}
      onPageChange={vi.fn()}
      onClose={onClose}
      onMinSimilarityChange={vi.fn()}
    />
  );
}

beforeEach(() => {
  vi.stubGlobal("desktopApi", { findSimilarImages: vi.fn(async () => ({ ok: true, results: [] })) });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DesktopSimilarImagesWorkspace", () => {
  it("switches between grid and list and goes back, without a title in the page", async () => {
    const onClose = vi.fn();
    render(
      <DesktopStoreProvider>
        <Workspace onClose={onClose} />
      </DesktopStoreProvider>,
    );
    await act(async () => undefined);
    expect(screen.queryByRole("heading")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
