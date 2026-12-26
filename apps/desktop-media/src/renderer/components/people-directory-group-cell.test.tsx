// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PeopleDirectoryGroupCell } from "./people-directory-group-cell";

beforeEach(() => {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(768);
  vi.spyOn(window, "innerWidth", "get").mockReturnValue(1024);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function openPickerAt(buttonTop: number): CSSStyleDeclaration {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(900, buttonTop, 24, 24));
  render(
    <PeopleDirectoryGroupCell
      assignedGroups={[]}
      allGroups={[{ id: "group-1", name: "Family" }]}
      isBusy={false}
      onRemoveGroup={vi.fn()}
      onAddGroup={vi.fn()}
      onCreateGroup={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add group" }));
  expect(screen.getByRole("button", { name: "Family" })).toBeVisible();
  const popup = screen.getByPlaceholderText("Search or pick…").closest<HTMLElement>(".fixed");
  if (!popup) throw new Error("The picker is not open");
  return popup.style;
}

describe("PeopleDirectoryGroupCell", () => {
  it("opens the picker below a button at the top", () => {
    const style = openPickerAt(100);
    expect(style.top).toBe("128px");
    expect(style.bottom).toBe("");
    expect(style.maxHeight).toBe("632px");
    expect(style.left).toBe("760px");
  });

  it("opens the picker below in the lower half while it fits, and keeps that while the page scrolls", () => {
    const style = openPickerAt(500);
    expect(style.top).toBe("528px");
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(900, 700, 24, 24));
    fireEvent.scroll(window);
    expect(style.top).toBe("728px");
    expect(style.bottom).toBe("");
  });

  it("opens the picker above a button at the bottom", () => {
    const style = openPickerAt(700);
    expect(style.top).toBe("");
    expect(style.bottom).toBe("72px");
    expect(style.maxHeight).toBe("688px");
  });
});
