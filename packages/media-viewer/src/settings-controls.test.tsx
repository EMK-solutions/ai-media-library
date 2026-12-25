// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SettingsCheckboxField, SettingsNumberField } from "./settings-controls";

describe("settings controls", () => {
  afterEach(cleanup);

  it("shows and hides the description", () => {
    render(
      <SettingsCheckboxField title="Skip videos" description="Shows photos only." checked={false} onChange={vi.fn()} checkboxClassName="" />,
    );
    const help = screen.getByRole("button", { name: "Toggle description for Skip videos" });
    expect(screen.queryByText("Shows photos only.")).toBeNull();
    fireEvent.click(help);
    expect(screen.getByText("Shows photos only.")).toBeTruthy();
    expect(help.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(help);
    expect(screen.queryByText("Shows photos only.")).toBeNull();
  });

  it("names the number field by its title", () => {
    render(<SettingsNumberField title="Port" description="" value={5} min={1} max={10} onChange={vi.fn()} />);
    expect(screen.getByRole("spinbutton", { name: "Port" })).toBeTruthy();
    expect(screen.getByTitle("Toggle description for Port")).toBeTruthy();
  });

  it("does not save a number outside the range", () => {
    const onChange = vi.fn();
    render(<SettingsNumberField title="Port" description="" value={5} min={1} max={10} onChange={onChange} />);
    const input = screen.getByRole("spinbutton");
    fireEvent.change(input, { target: { value: "20" } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Value must be between 1 and 10.")).toBeTruthy();
  });
});
