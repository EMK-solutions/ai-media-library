// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { DesktopApi } from "../../shared/ipc";
import { DesktopFaceTagsTabContent } from "./DesktopFaceTagsTabContent";

vi.mock("../stores/desktop-store", () => ({
  useDesktopStore: (selector: (state: unknown) => unknown) => selector({ faceDetectionSettings: {} }),
}));

function renderTab(detectFacesForMediaItem: () => ReturnType<DesktopApi["detectFacesForMediaItem"]>): void {
  vi.stubGlobal("desktopApi", {
    listPersonTagsWithFaceCounts: async () => [],
    listFaceInstancesForMediaItem: async () => [],
    detectFacesForMediaItem,
  });
  render(
    <DesktopFaceTagsTabContent
      mediaItemId="photo"
      sourcePath="/photos/a.jpg"
      imageWidth={100}
      imageHeight={100}
      boundingBoxes={[]}
      faceDisplayOrder={[]}
      selectedIndex={null}
      onSelectIndex={() => undefined}
      onBoundingBoxesReplace={() => undefined}
      onRefreshMetadataBoxes={async () => []}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Detect faces - local" }));
}

describe("DesktopFaceTagsTabContent", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("does not show a detection without faces as a failure", async () => {
    renderTab(async () => ({ success: true, faceCount: 0 }));
    expect(await screen.findByRole("status")).toHaveTextContent("No faces detected for this photo.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says in plain words that a detection was stopped", async () => {
    renderTab(async () => ({ success: false, faceCount: 0, stopped: true }));
    expect(await screen.findByRole("status")).toHaveTextContent("Face detection was stopped.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a failed detection as an alert", async () => {
    renderTab(async () => {
      throw new Error("Model is missing.");
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Model is missing.");
  });
});
