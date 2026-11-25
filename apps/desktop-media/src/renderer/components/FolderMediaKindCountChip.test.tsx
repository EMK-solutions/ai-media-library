// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FolderMediaKindCountChip } from "./FolderMediaKindCountChip";

describe("FolderMediaKindCountChip", () => {
  afterEach(cleanup);

  it("stays a label when the count is zero", () => {
    render(
      <FolderMediaKindCountChip
        kind="video"
        count={0}
        otherKindCount={3}
        selected={false}
        icon={<span>video</span>}
        onToggle={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Show only videos" })).not.toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("toggles the selected kind when the count is above zero", () => {
    const onToggle = vi.fn();
    render(
      <FolderMediaKindCountChip
        kind="image"
        count={2}
        otherKindCount={1}
        selected
        icon={<span>photo</span>}
        onToggle={onToggle}
      />,
    );
    const button = screen.getByRole("button", { name: "Show only photos" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith("image");
  });

  it("does not offer a photo filter when there are no videos", () => {
    render(
      <FolderMediaKindCountChip
        kind="image"
        count={4}
        otherKindCount={0}
        selected={false}
        icon={<span>photo</span>}
        onToggle={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Show only photos" })).not.toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("does not offer a video filter when there are no photos", () => {
    render(
      <FolderMediaKindCountChip
        kind="video"
        count={2}
        otherKindCount={0}
        selected={false}
        icon={<span>video</span>}
        onToggle={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Show only videos" })).not.toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });
});
