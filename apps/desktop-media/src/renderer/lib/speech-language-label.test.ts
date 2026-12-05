import { describe, expect, it } from "vitest";
import { formatTopSpeechLanguages, selectSpeechTopLanguages, speechLanguageLabel } from "./speech-language-label";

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
  it("keeps the leading names and drops the noisy tail", () => {
    expect(
      formatTopSpeechLanguages([
        { code: "en", count: 12 },
        { code: "fr", count: 4 },
        { code: "de", count: 1 },
        { code: "ru", count: 1 },
      ]),
    ).toBe("English 12, French 4");
  });
});

describe("selectSpeechTopLanguages", () => {
  it("stops at the first language under 10% and under half the one above", () => {
    expect(
      selectSpeechTopLanguages([
        { code: "en", count: 70 },
        { code: "ru", count: 22 },
        { code: "fr", count: 6 },
        { code: "tr", count: 1 },
      ]),
    ).toEqual([
      { code: "en", count: 70 },
      { code: "ru", count: 22 },
    ]);
  });

  it("keeps languages that stay close to the one above them", () => {
    expect(
      selectSpeechTopLanguages([
        { code: "en", count: 48 },
        { code: "ru", count: 40 },
        { code: "uk", count: 12 },
      ]).map((item) => item.code),
    ).toEqual(["en", "ru", "uk"]);
  });

  it("keeps every language at 10% or more, including one past the old cap", () => {
    expect(
      selectSpeechTopLanguages([
        { code: "en", count: 20 },
        { code: "ru", count: 16 },
        { code: "de", count: 14 },
        { code: "uk", count: 13 },
        { code: "es", count: 12 },
        { code: "fr", count: 12 },
        { code: "tr", count: 1 },
      ]).map((item) => item.code),
    ).toEqual(["en", "ru", "de", "uk", "es", "fr"]);
  });

  it("shows the leading language even when every language is under 10%", () => {
    const languages = Array.from({ length: 12 }, (_, index) => ({ code: `l${index}`, count: 8 }));
    const shown = selectSpeechTopLanguages(languages);
    expect(shown[0]).toEqual({ code: "l0", count: 8 });
    expect(shown.length).toBeGreaterThan(0);
  });
});
