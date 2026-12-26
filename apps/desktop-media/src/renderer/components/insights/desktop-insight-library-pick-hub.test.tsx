// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DesktopInsightLibraryPickHub } from "./desktop-insight-library-pick-hub";

afterEach(cleanup);

describe("DesktopInsightLibraryPickHub", () => {
  it("shows the parent folder of two libraries with the same name", () => {
    const onPickLibrary = vi.fn();
    const roots = ["C:\\Family\\Photos", "D:\\Work\\Photos", "/media/Scans"];
    render(<DesktopInsightLibraryPickHub emptyMessage="No libraries" libraryRoots={roots} onPickLibrary={onPickLibrary} />);
    expect(screen.getByText("Photos (Family)")).toBeVisible();
    expect(screen.getByText("Photos (Work)")).toBeVisible();
    expect(screen.getByText("Scans")).toBeVisible();
    expect(screen.queryByRole("heading")).toBeNull();
    fireEvent.click(screen.getByText("Photos (Work)"));
    expect(onPickLibrary).toHaveBeenCalledExactlyOnceWith("D:\\Work\\Photos");
  });

  it("says when there is no library", () => {
    render(<DesktopInsightLibraryPickHub emptyMessage="No libraries" libraryRoots={[]} onPickLibrary={vi.fn()} />);
    expect(screen.getByText("No libraries")).toBeVisible();
  });
});
