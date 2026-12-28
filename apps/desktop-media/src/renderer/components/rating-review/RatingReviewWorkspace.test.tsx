// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { RatingReviewDesktopApi, RatingReviewItem } from "../../../shared/rating-review-ipc";
import { DesktopStoreProvider } from "../../stores/desktop-store";
import { RatingReviewWorkspace } from "./RatingReviewWorkspace";

const CHANGED: RatingReviewItem = {
  mediaItemId: "1",
  sourcePath: "/photos/beach.jpg",
  mediaKind: "image",
  reason: "file-changed",
  appRating: 4,
  fileRating: 2,
};
const FAILED: RatingReviewItem = {
  mediaItemId: "2",
  sourcePath: "/photos/locked.jpg",
  mediaKind: "image",
  reason: "write-failed",
  appRating: 5,
  fileRating: 0,
};

function show(...lists: RatingReviewItem[][]) {
  const list = vi.fn<RatingReviewDesktopApi["list"]>();
  for (const items of lists) list.mockResolvedValueOnce({ items, total: items.length });
  const resolve = vi.fn<RatingReviewDesktopApi["resolve"]>(async () => ({ ok: true, failedWrites: 0 }));
  Object.defineProperty(window, "desktopApi", { configurable: true, value: { ratingReview: { list, resolve } } });
  render(
    <DesktopStoreProvider>
      <RatingReviewWorkspace />
    </DesktopStoreProvider>,
  );
  return { resolve };
}

afterEach(cleanup);

describe("RatingReviewWorkspace", () => {
  it("explains the empty list", async () => {
    show([]);
    expect(await screen.findByText(/^No ratings to review\./)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows both ratings and saves the choice for one file", async () => {
    const { resolve } = show([CHANGED, FAILED], [FAILED]);
    const row = within(await screen.findByRole("group", { name: "beach.jpg" }));
    expect(row.getByRole("button", { name: /^Keep mine 4\s*stars$/ })).toBeEnabled();
    expect(row.queryByRole("button", { name: "Save again" })).toBeNull();
    fireEvent.click(row.getByRole("button", { name: /^Use the file's 2\s*stars$/ }));
    await waitFor(() => expect(screen.queryByText("beach.jpg")).toBeNull());
    expect(resolve.mock.calls).toEqual([[["1"], "file"]]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save again" })).toHaveFocus());
    expect(screen.getByText("1 file")).toBeVisible();
  });

  it("offers to save a failed rating again and says when that fails", async () => {
    const { resolve } = show([FAILED], [FAILED]);
    resolve.mockResolvedValueOnce({ ok: true, failedWrites: 1 });
    expect(await screen.findByText("Not saved in the file")).toBeVisible();
    expect(screen.getByRole("button", { name: "Use the file's unrated" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Save again" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("1 rating could not be saved in its file.");
    expect(resolve.mock.calls).toEqual([[["2"], "retry"]]);
  });

  it("does not offer the rating of a file that cannot be read", async () => {
    show([{ ...FAILED, fileRating: null }]);
    expect(await screen.findByRole("button", { name: "Save again" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Use the file/ })).toBeNull();
  });

  it("keeps all at once, but asks before it replaces all", async () => {
    const { resolve } = show([CHANGED, FAILED], [CHANGED, FAILED], []);
    fireEvent.click(await screen.findByRole("button", { name: "Keep all mine" }));
    await waitFor(() => expect(resolve).toHaveBeenCalledWith("all", "app"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Use all from files" })).toBeEnabled());

    fireEvent.click(screen.getByRole("button", { name: "Use all from files" }));
    const dialog = within(screen.getByRole("dialog", { name: "Use the ratings from the files?" }));
    expect(resolve).toHaveBeenCalledTimes(1);
    fireEvent.click(dialog.getByRole("button", { name: "Use all from files" }));
    await waitFor(() => expect(resolve).toHaveBeenLastCalledWith("all", "file"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
