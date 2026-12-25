// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { MediaItemActionsMenu } from "./media-item-actions-menu";
import { MediaItemGridCard } from "./media-item-grid-card";
import { MediaItemListRow } from "./media-item-list-row";

const menu = <MediaItemActionsMenu actions={[{ id: "a", label: "Find similar" }]} buttonTitle="Actions" />;
const views = {
  "grid card": <MediaItemGridCard title="Photo" onClick={vi.fn()} actions={menu} />,
  "list row": <MediaItemListRow title="Photo" onClick={vi.fn()} thumbnail={null} actions={menu} />,
};

const button = (): HTMLElement => screen.getByRole("button", { name: "Actions" });
/** The element that hides the button. It is the parent of the menu root. */
const slot = (): HTMLElement => button().parentElement!.parentElement!;

describe.each(Object.entries(views))("actions of a %s", (_name, view) => {
  afterEach(cleanup);

  it("appear with the keyboard focus and hide without it", () => {
    render(view);
    expect(slot()).toHaveStyle({ opacity: "0", pointerEvents: "none" });
    act(() => button().focus());
    expect(slot()).toHaveStyle({ opacity: "1", pointerEvents: "auto" });
    act(() => button().blur());
    expect(slot()).toHaveStyle({ opacity: "0" });
  });

  it("do not stay visible because of the focus in the open menu", () => {
    render(view);
    act(() => button().focus());
    fireEvent.click(button());
    act(() => screen.getByRole("menuitem", { name: "Find similar" }).focus());
    expect(slot()).toHaveStyle({ opacity: "0" });
  });
});
