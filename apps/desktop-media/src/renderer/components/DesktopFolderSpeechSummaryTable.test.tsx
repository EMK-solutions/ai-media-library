// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DesktopFolderSpeechSummaryTable } from "./DesktopFolderSpeechSummaryTable";

describe("DesktopFolderSpeechSummaryTable", () => {
  afterEach(cleanup);

  it("shows search index percent and hides the index button and the speech count", () => {
    render(
      <DesktopFolderSpeechSummaryTable
        rootFolderPath="C:\\Videos"
        rowSpecs={[{ rowId: "singleFolder", folderPath: "C:\\Videos", name: "Videos", recursive: false }]}
        speechByRowId={{
          singleFolder: {
            doneCount: 10,
            failedCount: 0,
            totalImages: 20,
            label: "partial",
            videosWithoutVoiceCount: 0,
            speechMissingSearchCount: 6,
            languageCount: 1,
            topLanguages: [{ code: "en", count: 10 }],
          },
        }}
        allDone
        streamError={null}
        onRunPipeline={vi.fn()}
      />,
    );

    expect(screen.getByText("Search index")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Index speech for search" })).not.toBeInTheDocument();
    expect(screen.getByText("50%")).toBeVisible();
    expect(screen.getByText("40%")).toBeVisible();
    expect(screen.queryByText("(10)")).not.toBeInTheDocument();
  });
});
