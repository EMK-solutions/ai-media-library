// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  clearSpeechMenuDownload,
  requestSpeechMenuDownload,
  SpeechMenuDownloadHost,
} from "./speech-menu-download-host";

describe("SpeechMenuDownloadHost", () => {
  afterEach(() => {
    clearSpeechMenuDownload();
    cleanup();
  });

  it("stays closed until the folder menu asks, then confirms outside that menu", () => {
    const onConfirm = vi.fn();
    render(<SpeechMenuDownloadHost />);
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      requestSpeechMenuDownload({
        speechMissing: true,
        offerTextEmbed: true,
        excludeTextEmbedByDefault: false,
        onConfirm,
      });
    });

    screen.getByRole("dialog", { name: "Download models for video speech?" });
    fireEvent.click(screen.getByRole("button", { name: /^Download$/ }));
    expect(onConfirm).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
