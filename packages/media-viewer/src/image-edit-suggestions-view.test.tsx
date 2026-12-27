// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ImageEditSuggestionsView } from "./image-edit-suggestions-view";

describe("ImageEditSuggestionsView", () => {
  afterEach(cleanup);

  it("shows the toggle and the page switch in one sticky row, without a heading", () => {
    const onChange = vi.fn();
    const onPageChange = vi.fn();
    const { container } = render(
      <ImageEditSuggestionsView
        hasFolderSelected
        variant="rotationReview"
        items={[]}
        headerPagination={{ page: 1, pageSize: 24, total: 30, onPageChange }}
        includeSubfoldersToggle={{ checked: false, onChange, label: "Include subfolders" }}
      />,
    );
    const header = container.querySelector("header");
    const toggle = screen.getByRole("checkbox", { name: "Include subfolders" });
    const next = screen.getByRole("button", { name: "Next page" });
    expect(header?.contains(toggle)).toBe(true);
    expect(header?.contains(next)).toBe(true);
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    expect(screen.queryByRole("heading")).toBeNull();

    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(true);
    fireEvent.click(next);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it("shows the summary of the suggestions", () => {
    const { container } = render(<ImageEditSuggestionsView hasFolderSelected items={[]} />);
    expect(container.querySelector("header")?.textContent).toBe("Suggested photos: 0 | High priority photos: 0");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("has no header without a toggle, a summary and pages", () => {
    const { container } = render(
      <ImageEditSuggestionsView
        hasFolderSelected
        variant="rotationReview"
        items={[]}
        headerPagination={{ page: 1, pageSize: 24, total: 0, onPageChange: vi.fn() }}
      />,
    );
    expect(container.querySelector("header")).toBeNull();
  });
});
