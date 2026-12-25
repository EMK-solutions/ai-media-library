// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ProductWelcomeModal } from "./product-welcome-modal";

const MODELS = "AI models and licenses";

function press(key: string): void {
  fireEvent.keyDown(document.activeElement ?? document.body, { key });
}

/** Opens the table of models from the slide that has the button for it. */
function openModels(): void {
  for (let slide = 0; slide < 20; slide += 1) {
    const button = screen.queryByRole("button", { name: /models/i });
    if (button) {
      fireEvent.click(button);
      return;
    }
    press("ArrowRight");
  }
}

describe("ProductWelcomeModal", () => {
  afterEach(cleanup);

  it("sends keys only to the table of models while it is open", () => {
    const onClose = vi.fn();
    render(<ProductWelcomeModal open onClose={onClose} />);
    openModels();
    expect(screen.getByRole("dialog", { name: MODELS })).toBeVisible();
    const page = screen.getByText(/^\d+ \/ \d+$/).textContent;

    press("ArrowLeft");
    press("ArrowRight");
    press("ArrowRight");
    expect(screen.getByText(/^\d+ \/ \d+$/)).toHaveTextContent(page!);
    press("Escape");
    expect(screen.queryByRole("dialog", { name: MODELS })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    press("Escape");
    expect(onClose).toHaveBeenCalledOnce();
  });
});
