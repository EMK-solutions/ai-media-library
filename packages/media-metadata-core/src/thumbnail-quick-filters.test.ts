import { describe, expect, it } from "vitest";
import {
  countActiveQuickFilters,
  DEFAULT_THUMBNAIL_QUICK_FILTERS,
  matchesThumbnailQuickFilters,
} from "./thumbnail-quick-filters";

const emptyMetadata = { metadata: null };

describe("media kind quick filter", () => {
  it("shows only the selected kind", () => {
    const videosOnly = { ...DEFAULT_THUMBNAIL_QUICK_FILTERS, mediaKind: "video" as const };
    expect(matchesThumbnailQuickFilters({ ...emptyMetadata, mediaKind: "video" }, videosOnly)).toBe(true);
    expect(matchesThumbnailQuickFilters({ ...emptyMetadata, mediaKind: "image" }, videosOnly)).toBe(false);
  });

  it("shows both kinds when the kind filter is cleared", () => {
    expect(
      matchesThumbnailQuickFilters({ ...emptyMetadata, mediaKind: "video" }, DEFAULT_THUMBNAIL_QUICK_FILTERS),
    ).toBe(true);
    expect(
      matchesThumbnailQuickFilters({ ...emptyMetadata, mediaKind: "image" }, DEFAULT_THUMBNAIL_QUICK_FILTERS),
    ).toBe(true);
  });

  it("combines the kind filter with another quick filter", () => {
    const photosRatedAtLeastFour = {
      ...DEFAULT_THUMBNAIL_QUICK_FILTERS,
      mediaKind: "image" as const,
      userRatingEnabled: true,
      userRating: "gte_4" as const,
    };
    expect(
      matchesThumbnailQuickFilters(
        { ...emptyMetadata, mediaKind: "image", fileStarRating: 5 },
        photosRatedAtLeastFour,
      ),
    ).toBe(true);
    expect(
      matchesThumbnailQuickFilters(
        { ...emptyMetadata, mediaKind: "image", fileStarRating: 2 },
        photosRatedAtLeastFour,
      ),
    ).toBe(false);
    expect(
      matchesThumbnailQuickFilters(
        { ...emptyMetadata, mediaKind: "video", fileStarRating: 5 },
        photosRatedAtLeastFour,
      ),
    ).toBe(false);
  });

  it("counts the kind filter as an active filter", () => {
    expect(countActiveQuickFilters(DEFAULT_THUMBNAIL_QUICK_FILTERS)).toBe(0);
    expect(countActiveQuickFilters({ ...DEFAULT_THUMBNAIL_QUICK_FILTERS, mediaKind: "video" })).toBe(1);
    expect(
      countActiveQuickFilters({
        ...DEFAULT_THUMBNAIL_QUICK_FILTERS,
        mediaKind: "image",
        peopleEnabled: true,
      }),
    ).toBe(2);
  });
});
