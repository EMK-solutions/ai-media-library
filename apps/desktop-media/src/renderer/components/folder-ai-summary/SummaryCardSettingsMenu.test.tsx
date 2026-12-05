// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SummaryCardSettingsMenu } from "./SummaryCardSettingsMenu";

describe("SummaryCardSettingsMenu toggle", () => {
  afterEach(cleanup);

  it("uses a check when selected and a box when not", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SummaryCardSettingsMenu
        toggle={{ label: "Add transcribed text to AI search index", checked: false, onChange }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Card settings" }));
    const item = screen.getByRole("menuitemcheckbox", { name: "Add transcribed text to AI search index" });
    expect(item.querySelector(".lucide-square")).not.toBeNull();
    expect(item.querySelector(".lucide-check")).toBeNull();

    fireEvent.click(item);
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(
      <SummaryCardSettingsMenu
        toggle={{ label: "Add transcribed text to AI search index", checked: true, onChange }}
      />,
    );
    const checked = screen.getByRole("menuitemcheckbox", { name: "Add transcribed text to AI search index" });
    expect(checked.querySelector(".lucide-check")).not.toBeNull();
    expect(checked.querySelector(".lucide-square")).toBeNull();
  });
});
