// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Camera } from "lucide-react";
import { afterEach, describe, expect, it } from "vitest";
import { SummaryMediaCountCard } from "./SummaryMediaCountCard";

describe("SummaryMediaCountCard", () => {
  afterEach(cleanup);

  it("shows the grouped count, or a spinner while loading", () => {
    const { container, rerender } = render(<SummaryMediaCountCard icon={Camera} label="Images" count={23000} />);
    expect(screen.getByText("Images")).toBeVisible();
    expect(screen.getByText("23 000")).toBeVisible();

    rerender(<SummaryMediaCountCard icon={Camera} label="Images" count={0} loading />);
    expect(screen.queryByText("0")).toBeNull();
    expect(container.querySelector(".animate-spin")).not.toBeNull();
  });
});
