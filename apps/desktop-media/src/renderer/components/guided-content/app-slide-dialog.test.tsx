// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Sparkles } from "lucide-react";
import { AppSlideDialog } from "./app-slide-dialog";
import type { GuidedSlideConfig } from "./guided-slide-types";

function slide(id: string, headline: string, blockTitle: string): GuidedSlideConfig {
  return {
    id,
    slideHeadline: headline,
    icon: Sparkles,
    blocks: [{ title: blockTitle, body: `${blockTitle} body` }],
  };
}

describe("AppSlideDialog", () => {
  afterEach(() => {
    cleanup();
  });

  it("confirms with Download and Cancel", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <AppSlideDialog
        title="Save this folder?"
        icon={Sparkles}
        actions={[
          { label: "Download", variant: "primary", onClick: onConfirm },
          { label: "Cancel", onClick: onCancel },
        ]}
        onClose={onCancel}
      >
        <p>About 600 MB.</p>
      </AppSlideDialog>,
    );

    expect(screen.getByRole("dialog", { name: "Save this folder?" })).toBeInTheDocument();
    expect(screen.getByText("About 600 MB.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "More info" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("opens catalog slides from More info and returns with Previous", () => {
    const onConfirm = vi.fn();
    render(
      <AppSlideDialog
        title="Download models for video speech?"
        icon={Sparkles}
        infoSlides={[slide("speech", "Video speech to text", "Spoken words become text"), slide("next", "Second slide", "More detail")]}
        actions={[
          { label: "Download", variant: "primary", onClick: onConfirm },
          { label: "Cancel", onClick: vi.fn() },
          { label: "More info", opensInfo: true },
        ]}
        onClose={vi.fn()}
      >
        <p>Speech to text</p>
      </AppSlideDialog>,
    );

    fireEvent.click(screen.getByRole("button", { name: "More info" }));
    const info = screen.getByRole("dialog", { name: "Video speech to text" });
    expect(screen.getByRole("heading", { name: "Video speech to text" })).toHaveFocus();
    expect(info).toHaveTextContent("Spoken words become text");
    expect(screen.getByRole("button", { name: "Previous" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog", { name: "Second slide" })).toHaveTextContent("More detail");
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByRole("dialog", { name: "Download models for video speech?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("changes slides with the arrow keys and closes with Escape", () => {
    const onClose = vi.fn();
    render(
      <AppSlideDialog
        title="Download?"
        icon={Sparkles}
        infoSlides={[slide("speech", "Video speech to text", "Spoken words become text")]}
        actions={[{ label: "More info", opensInfo: true }]}
        onClose={onClose}
      />,
    );
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(screen.getByRole("dialog", { name: "Video speech to text" })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(screen.getByRole("dialog", { name: "Download?" })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
