// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SuggestionViewActions } from "./SuggestionViewActions";

afterEach(cleanup);

describe("SuggestionViewActions", () => {
  it.each([
    ["the image edit suggestions", false, "Back to photos"],
    ["the review of wrongly rotated images", true, "Close wrongly rotated images"],
  ])("closes %s", (_name, rotationReview, label) => {
    const onClose = vi.fn();
    render(<SuggestionViewActions rotationReview={rotationReview} onClose={onClose} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
