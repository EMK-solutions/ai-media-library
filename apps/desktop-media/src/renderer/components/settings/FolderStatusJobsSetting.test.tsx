// @vitest-environment jsdom

import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DesktopStoreProvider, useDesktopStore } from "../../stores/desktop-store";
import { FolderStatusJobsSetting } from "./FolderStatusJobsSetting";

const JOB_NAMES = [
  "AI search index",
  "Face detection",
  "Image analysis",
  "Rotation",
  "Speech to text",
  "Geo-location",
];

function StoredJobs(): ReactElement {
  const jobs = useDesktopStore((state) => state.folderScanningSettings.folderStatusJobs);
  return <output>{jobs.join(" ")}</output>;
}

function checkedNames(): string[] {
  return JOB_NAMES.filter((name) => (screen.getByRole("checkbox", { name }) as HTMLInputElement).checked);
}

describe("FolderStatusJobsSetting", () => {
  beforeEach(() => {
    render(
      <DesktopStoreProvider>
        <FolderStatusJobsSetting className="box" />
        <StoredJobs />
      </DesktopStoreProvider>,
    );
  });

  afterEach(cleanup);

  it("shows the six jobs in a named group, with the default ones checked", () => {
    const group = screen.getByRole("group", { name: "Counts toward folder status" });
    const names = within(group)
      .getAllByRole("checkbox")
      .map((checkbox) => checkbox.closest("label")?.textContent);
    expect(names).toEqual(JOB_NAMES);
    expect(checkedNames()).toEqual(["AI search index", "Face detection", "Image analysis"]);
  });

  it("stores a click", () => {
    fireEvent.click(screen.getByRole("checkbox", { name: "Geo-location" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Image analysis" }));
    expect(screen.getByRole("status")).toHaveTextContent("semantic face geo");
    expect(checkedNames()).toEqual(["AI search index", "Face detection", "Geo-location"]);
  });

  it("allows to turn every job off", () => {
    for (const name of checkedNames()) fireEvent.click(screen.getByRole("checkbox", { name }));
    expect(checkedNames()).toEqual([]);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
