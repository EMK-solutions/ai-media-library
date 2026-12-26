// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DuplicateFilesHeader } from "./duplicate-files-header";

afterEach(cleanup);

describe("DuplicateFilesHeader", () => {
  it("switches the view off while the scan runs, and still closes", () => {
    const onClose = vi.fn();
    render(<DuplicateFilesHeader viewMode="by-folder" onClose={onClose} />);
    expect(screen.getByRole("button", { name: "By folder" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "By file" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "By file" })).toHaveAttribute("title", "Available when the scan completes");
    fireEvent.click(screen.getByRole("button", { name: "Exit duplicates view" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows which view is open and switches it", () => {
    const onViewModeChange = vi.fn();
    render(<DuplicateFilesHeader viewMode="by-file" onViewModeChange={onViewModeChange} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "By folder" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "By file" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "By folder" }));
    expect(onViewModeChange).toHaveBeenCalledExactlyOnceWith("by-folder");
    expect(screen.getAllByRole("button").at(-1)).toHaveAccessibleName("Exit duplicates view");
  });

  it("has a row in the page only with warnings", () => {
    const props = { viewMode: "by-folder", onViewModeChange: vi.fn(), onClose: vi.fn() } as const;
    const { container, rerender } = render(<DuplicateFilesHeader {...props} warnings={[]} />);
    expect(container.children).toHaveLength(1);
    rerender(<DuplicateFilesHeader {...props} warnings={["Two files were skipped."]} />);
    expect(container.children).toHaveLength(2);
    expect(container.lastElementChild).toHaveTextContent("Two files were skipped.");
  });
});
