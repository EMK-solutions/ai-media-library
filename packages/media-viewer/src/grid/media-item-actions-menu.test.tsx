// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MediaItemActionsMenu } from "./media-item-actions-menu";

describe("MediaItemActionsMenu", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders menu content in a portal and closes on outside click", async () => {
    const onOpenChange = vi.fn();
    render(
      <MediaItemActionsMenu
        onOpenChange={onOpenChange}
        actions={[{ id: "copy", label: "Copy" }]}
      />,
    );

    fireEvent.click(screen.getByTitle("Open media item actions"));

    expect(await screen.findByRole("menu")).toBeVisible();
    expect(document.body).toContainElement(screen.getByRole("menu"));

    fireEvent.mouseDown(document.body);

    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("keeps the menu open when closeOnSelect is false and renders custom content", async () => {
    const onSelect = vi.fn();
    render(
      <MediaItemActionsMenu
        actions={[{ id: "albums", label: "Albums", closeOnSelect: false, onSelect }]}
        renderContent={() => <div>Nested content</div>}
      />,
    );

    fireEvent.click(screen.getByTitle("Open media item actions"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Albums" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("menu")).toBeVisible();
    expect(screen.getByText("Nested content")).toBeVisible();
  });

  it.each([
    ["down from a button at the top", 10, { top: "46px", bottom: "" }],
    ["up from a button at the bottom", 700, { top: "", bottom: "72px" }],
  ])("opens %s and stays inside the window", (_name, buttonTop, expected) => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(768);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1024);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(800, buttonTop, 32, 32));
    render(<MediaItemActionsMenu actions={[{ id: "copy", label: "Copy" }]} />);

    fireEvent.click(screen.getByTitle("Open media item actions"));

    const { style } = screen.getByRole("menu");
    expect({ top: style.top, bottom: style.bottom }).toEqual(expected);
    expect(style.right).toBe("192px");
    expect(style.maxHeight).toBe(buttonTop === 10 ? "714px" : "688px");
    expect(style.overflowY).toBe("auto");
  });

  describe("in the lower half of the window", () => {
    const openMenu = (buttonTop: number, maxContentHeight?: number): void => {
      vi.spyOn(window, "innerHeight", "get").mockReturnValue(768);
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(800, buttonTop, 32, 32));
      render(<MediaItemActionsMenu actions={[{ id: "copy", label: "Copy" }]} maxContentHeight={maxContentHeight} />);
      fireEvent.click(screen.getByTitle("Open media item actions"));
    };

    it("opens down while it fits, and up when its largest content does not", () => {
      openMenu(500);
      expect(screen.getByRole("menu").style.top).toBe("536px");
      cleanup();
      openMenu(500, 295);
      expect(screen.getByRole("menu").style.bottom).toBe("272px");
    });

    it("keeps its direction while the page scrolls, and chooses again when it opens again", () => {
      openMenu(500);
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(800, 700, 32, 32));
      fireEvent.scroll(window);
      expect(screen.getByRole("menu").style.top).toBe("736px");
      fireEvent.click(screen.getByTitle("Open media item actions"));
      fireEvent.click(screen.getByTitle("Open media item actions"));
      expect(screen.getByRole("menu").style.bottom).toBe("72px");
    });
  });

  it("closes on Escape", async () => {
    render(<MediaItemActionsMenu actions={[{ id: "copy", label: "Copy" }]} />);

    fireEvent.click(screen.getByTitle("Open media item actions"));
    expect(await screen.findByRole("menu")).toBeVisible();

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });
});
