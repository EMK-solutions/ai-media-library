import { describe, expect, it } from "vitest";
import { formatTopSpeechLanguages, speechLanguageLabel } from "./speech-language-label";

describe("speechLanguageLabel", () => {
  it("names a two-letter whisper code", () => {
    expect(speechLanguageLabel("en")).toBe("English");
    expect(speechLanguageLabel("FR")).toBe("French");
  });

  it("keeps a code the runtime does not name", () => {
    expect(speechLanguageLabel("not-a-language")).toBe("not-a-language");
  });
});

describe("formatTopSpeechLanguages", () => {
  it("keeps the first three names with counts", () => {
    expect(
      formatTopSpeechLanguages([
        { code: "en", count: 12 },
        { code: "fr", count: 4 },
        { code: "de", count: 1 },
        { code: "ru", count: 1 },
      ]),
    ).toBe("English 12, French 4, German 1");
  });
});
