import { beforeEach, describe, expect, it, vi } from "vitest";

const getCalls: { sql: string; args: unknown[] }[] = [];
let nextRow = {
  total: 5,
  photo_done: 4,
  face_done: 3,
  semantic_done: 2,
  rotation_done: 1,
  rotation_wrong: 1,
  rotation_failed: 2,
  photo_failed: 0,
  face_failed: 0,
  semantic_failed: 0,
};

const speechRow = { total: 2, speech_done: 1, speech_failed: 1, speech_without_voice: 1 };
let speechLanguageRows: Array<{ lang: string; cnt: number }> = [];
let videoFaceRow = { total: 5, face_done: 3, face_failed: 0 };

const mockDb = {
  prepare: (sql: string) => ({
    get: (...args: unknown[]) => {
      getCalls.push({ sql, args });
      if (sql.includes("speech_analysis_processed_at")) return speechRow;
      if (sql.includes("mi.media_kind = 'video'") && sql.includes("face_detection_processed_at")) return videoFaceRow;
      return nextRow;
    },
    all: (...args: unknown[]) => {
      getCalls.push({ sql, args });
      if (sql.includes("speech_detected_language")) return speechLanguageRows;
      return [];
    },
  }),
};

vi.mock("./client", () => ({
  getDesktopDatabase: () => mockDb,
}));

vi.mock("./folder-analysis-status", () => ({
  DEFAULT_LIBRARY_ID: "local-default",
}));

vi.mock("./folder-geo-coverage", () => ({
  getFolderGeoCoverage: () => ({
    images: { total: 5, withGpsCount: 0, withoutGpsCount: 5, locationDetailsDoneCount: 0 },
    videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
    locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
    pathLlmLocationDetails: {
      doneCount: 0,
      totalImages: 5,
      filesWithCountry: 0,
      filesWithArea: 0,
      filesWithCity: 0,
      label: "not_done",
    },
  }),
}));

import { getFolderAiCoverage, getFolderSpeechCoverage } from "./folder-ai-coverage";

describe("getFolderAiCoverage", () => {
  beforeEach(() => {
    getCalls.length = 0;
    nextRow = {
      total: 5,
      photo_done: 4,
      face_done: 3,
      semantic_done: 2,
      rotation_done: 1,
      rotation_wrong: 1,
      rotation_failed: 2,
      photo_failed: 0,
      face_failed: 0,
      semantic_failed: 0,
    };
    videoFaceRow = { total: 5, face_done: 3, face_failed: 0 };
    speechLanguageRows = [];
  });

  it("aggregates image rotation detection from ai_metadata", () => {
    const coverage = getFolderAiCoverage({ folderPath: "C:\\photos", recursive: true });

    expect(coverage.rotation).toEqual({
      doneCount: 1,
      failedCount: 2,
      totalImages: 5,
      label: "partial",
      issueCount: 1,
    });
    expect(getCalls[0]?.sql).toContain("$.orientation_detection");
    expect(getCalls[0]?.sql).toContain("$.orientation_detection_error");
    expect(getCalls[0]?.sql).toContain("correction_angle_clockwise");
    expect(getCalls[0]?.sql).toContain("$.orientation_detection.confidence");
    expect(getCalls[0]?.sql).toContain("$.wrong_rotation_user_dismissed.dismissed_at");
    expect(getCalls[0]?.sql).toContain("$.orientation_detection.user_dismissed.dismissed_at");
    expect(getCalls[0]?.sql).toContain("$.orientation_detection.processed_at");
    expect(getCalls[0]?.sql).toContain("$.orientation_detection_error.failed_at");
    expect(getCalls[0]?.args[0]).toBe(0.9);
  });

  it("uses configured confidence threshold for wrong-rotation issue counts", () => {
    getFolderAiCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      minRotationConfidenceThreshold: 0.95,
    });

    expect(getCalls[0]?.args[0]).toBe(0.95);
  });

  it("keeps rotation failures separate while allowing progress UI to count them as processed", () => {
    nextRow = {
      total: 5,
      photo_done: 4,
      face_done: 3,
      semantic_done: 2,
      rotation_done: 3,
      rotation_wrong: 1,
      rotation_failed: 2,
      photo_failed: 0,
      face_failed: 0,
      semantic_failed: 0,
    };

    const coverage = getFolderAiCoverage({ folderPath: "C:\\photos", recursive: true });

    expect(coverage.rotation).toEqual({
      doneCount: 3,
      failedCount: 2,
      totalImages: 5,
      label: "done",
      issueCount: 1,
    });
  });

  it("does not classify a pipeline with failures and no successes as not done", () => {
    nextRow = {
      total: 10,
      photo_done: 4,
      face_done: 3,
      semantic_done: 2,
      rotation_done: 0,
      rotation_wrong: 0,
      rotation_failed: 2,
      photo_failed: 0,
      face_failed: 0,
      semantic_failed: 0,
    };

    const coverage = getFolderAiCoverage({ folderPath: "C:\\photos", recursive: true });

    expect(coverage.rotation).toEqual({
      doneCount: 0,
      failedCount: 2,
      totalImages: 10,
      label: "partial",
      issueCount: 0,
    });
  });

  it("counts a later face-detection failure even when an older processed timestamp exists", () => {
    nextRow = {
      total: 5,
      photo_done: 4,
      face_done: 2,
      semantic_done: 2,
      rotation_done: 1,
      rotation_wrong: 1,
      rotation_failed: 2,
      photo_failed: 0,
      face_failed: 1,
      semantic_failed: 0,
    };

    const coverage = getFolderAiCoverage({ folderPath: "C:\\photos", recursive: true });

    expect(coverage.face).toEqual({
      doneCount: 2,
      failedCount: 1,
      totalImages: 5,
      label: "partial",
      imagesWithFacesCount: 0,
      imagesWithTaggedFacesCount: 0,
      imagesWithSuggestedFacesCount: 0,
    });
    expect(getCalls[0]?.sql).toContain("mi.face_detection_failed_at >= mi.face_detection_processed_at");
    expect(getCalls[0]?.sql).toContain("mi.face_detection_processed_at > mi.face_detection_failed_at");
    const suggestionCall = getCalls.find((call) => call.sql.includes("media_item_person_suggestions"));
    expect(suggestionCall?.sql).toContain("fi.tag_id IS NULL");
    expect(suggestionCall?.sql).toContain("ps.exemplar_face_instance_id");
  });

  it("adds video files to the face-detection denominator when includeVideosInFaceCoverage is on", () => {
    const coverage = getFolderAiCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceCoverage: true,
    });

    expect(getCalls).toHaveLength(6);
    const videoCall = getCalls.find((call) => call.sql.includes("face_detection_processed_at") && call.sql.includes("mi.media_kind = 'video'"));
    expect(videoCall?.sql).toContain("mi.media_kind = 'video'");
    const videoPresence = getCalls.find((call) => call.sql.includes("with_faces") && call.sql.includes("mi.media_kind = 'video'"));
    expect(videoPresence?.sql).toContain("media_face_instances");
    expect(coverage.face.totalImages).toBe(10);
    expect(coverage.face.doneCount).toBe(6);
    expect(coverage.photo.totalImages).toBe(5);
    expect(coverage.faceKinds).toEqual({
      images: {
        doneCount: 3,
        failedCount: 0,
        totalImages: 5,
        label: "partial",
        imagesWithFacesCount: 0,
        imagesWithTaggedFacesCount: 0,
        imagesWithSuggestedFacesCount: 0,
      },
      videos: {
        doneCount: 3,
        failedCount: 0,
        totalImages: 5,
        label: "partial",
        imagesWithFacesCount: 0,
        imagesWithTaggedFacesCount: 0,
        imagesWithSuggestedFacesCount: 0,
      },
      videosInScope: true,
    });
  });

  it("keeps image and video face counts separate when images are done and videos are not", () => {
    nextRow = { ...nextRow, total: 4, face_done: 4, face_failed: 0 };
    videoFaceRow = { total: 3, face_done: 0, face_failed: 0 };

    const coverage = getFolderAiCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceCoverage: true,
    });

    expect(coverage.faceKinds?.images).toMatchObject({ doneCount: 4, totalImages: 4, label: "done" });
    expect(coverage.faceKinds?.videos).toEqual({
      doneCount: 0,
      failedCount: 0,
      totalImages: 3,
      label: "not_done",
      imagesWithFacesCount: 0,
      imagesWithTaggedFacesCount: 0,
      imagesWithSuggestedFacesCount: 0,
    });
    expect(coverage.face).toMatchObject({ doneCount: 4, failedCount: 0, totalImages: 7, label: "partial" });
    expect(coverage.faceKinds?.videosInScope).toBe(true);
  });

  it("reports an empty image pipeline for a video-only folder", () => {
    nextRow = { ...nextRow, total: 0, face_done: 0, face_failed: 0 };
    videoFaceRow = { total: 4, face_done: 1, face_failed: 0 };

    const coverage = getFolderAiCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceCoverage: true,
    });

    expect(coverage.faceKinds?.images.label).toBe("empty");
    expect(coverage.faceKinds?.images.totalImages).toBe(0);
    expect(coverage.faceKinds?.videos).toMatchObject({ doneCount: 1, totalImages: 4, label: "partial" });
    expect(coverage.face).toMatchObject({ doneCount: 1, totalImages: 4, label: "partial" });
  });

  it("reports an empty video pipeline when the folder has images only", () => {
    videoFaceRow = { total: 0, face_done: 0, face_failed: 0 };

    const coverage = getFolderAiCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceCoverage: true,
    });

    expect(coverage.faceKinds?.videos).toEqual({
      doneCount: 0,
      failedCount: 0,
      totalImages: 0,
      label: "empty",
      imagesWithFacesCount: 0,
      imagesWithTaggedFacesCount: 0,
      imagesWithSuggestedFacesCount: 0,
    });
    expect(coverage.face.totalImages).toBe(5);
    expect(coverage.faceKinds?.videosInScope).toBe(true);
  });

  it("leaves videos out of scope when video face detection is off", () => {
    const coverage = getFolderAiCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceCoverage: false,
    });

    expect(coverage.faceKinds?.videosInScope).toBe(false);
    expect(coverage.faceKinds?.videos).toEqual({
      doneCount: 0,
      failedCount: 0,
      totalImages: 0,
      label: "empty",
    });
    expect(coverage.face.totalImages).toBe(5);
    expect(coverage.face.doneCount).toBe(3);
    expect(
      getCalls.some((call) => call.sql.includes("mi.media_kind = 'video'") && call.sql.includes("face_detection_processed_at")),
    ).toBe(false);
  });

  it("counts speech coverage from videos only", () => {
    const coverage = getFolderAiCoverage({ folderPath: "C:\\photos", recursive: true });
    const speechCall = getCalls.find((call) => call.sql.includes("$.speech_analysis.has_speech"));
    expect(speechCall?.sql).toContain("mi.media_kind = 'video'");
    expect(speechCall?.sql).not.toContain("mi.mime_type LIKE 'image/%'");
    expect(coverage.speech).toEqual({
      doneCount: 1,
      failedCount: 1,
      totalImages: 2,
      label: "done",
      videosWithoutVoiceCount: 1,
      speechMissingSearchCount: 0,
      languageCount: 0,
      topLanguages: [],
    });
  });

  it("leaves language stats off the shared coverage query the face tab uses", () => {
    speechLanguageRows = [
      { lang: "en", cnt: 2 },
      { lang: "fr", cnt: 1 },
    ];
    const coverage = getFolderAiCoverage({ folderPath: "C:\\photos", recursive: true });
    expect(coverage.speech.languageCount).toBe(0);
    expect(coverage.speech.topLanguages).toEqual([]);
    expect(getCalls.some((call) => call.sql.includes("speech_detected_language"))).toBe(false);
  });

  it("attaches detected languages ordered by video count for the speech tab", () => {
    speechLanguageRows = [
      { lang: "en", cnt: 2 },
      { lang: "fr", cnt: 1 },
    ];
    const speech = getFolderSpeechCoverage({ folderPath: "C:\\photos", recursive: true });
    expect(speech.languageCount).toBe(2);
    expect(speech.topLanguages).toEqual([
      { code: "en", count: 2 },
      { code: "fr", count: 1 },
    ]);
    const languageCall = getCalls.find((call) => call.sql.includes("speech_detected_language"));
    expect(languageCall?.sql).toContain("$.speech_analysis.has_speech");
    expect(languageCall?.sql).toContain("$.speech_analysis.text");
  });

  it("labels a pipeline not_done when every attempted file failed", () => {
    speechRow.speech_done = 0;
    speechRow.speech_failed = 2;
    try {
      const coverage = getFolderAiCoverage({ folderPath: "C:\\photos", recursive: true });
      expect(coverage.speech.label).toBe("not_done");
      expect(coverage.speech.failedCount).toBe(2);
    } finally {
      speechRow.speech_done = 1;
      speechRow.speech_failed = 1;
    }
  });
});
