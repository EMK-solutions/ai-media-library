import { useCallback, type ReactElement } from "react";
import { MediaThumbnailGrid } from "@emk/media-viewer";
import type { DesktopMediaItemMetadata, FindSimilarImagesResultRow } from "../../../shared/ipc";
import { useMediaItemStarRatingChange } from "../../hooks/use-media-item-star-rating-change";
import { formatImageSimilarityPercent } from "../../lib/format-image-similarity-percent";
import { lookupMediaMetadataByItemId } from "../../lib/media-metadata-lookup";
import { formatPhotoTakenListLabel } from "../../lib/photo-date-format";
import { useDesktopStore, type DesktopStoreState } from "../../stores/desktop-store";
import { DesktopMediaItemListRow } from "../DesktopMediaItemListRow";
import { toFileUrl } from "../face-cluster-utils";

function renderListThumbnail(imageUrl: string | null | undefined, title: string, mediaType: "image" | "video"): ReactElement {
  if (mediaType === "video") {
    return (
      <video
        className="h-36 w-36 shrink-0 rounded-lg object-cover"
        src={imageUrl ?? undefined}
        muted
        preload="metadata"
        playsInline
      />
    );
  }
  return (
    <img
      className="h-36 w-36 shrink-0 rounded-lg object-cover"
      src={imageUrl ?? undefined}
      alt={title}
      loading="lazy"
      decoding="async"
    />
  );
}

export function inferMediaTypeFromPath(filePath: string): "image" | "video" {
  return /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(filePath) ? "video" : "image";
}

/** One page of similar images, as thumbnails or as a list with the similarity. */
export function SimilarImagesResults({
  rows,
  viewMode,
  onOpen,
}: {
  rows: readonly FindSimilarImagesResultRow[];
  viewMode: DesktopStoreState["viewMode"];
  /** Gets the position in `rows`. */
  onOpen: (index: number) => void;
}): ReactElement {
  const mediaMetadataByItemId = useDesktopStore((s) => s.mediaMetadataByItemId);
  const dateFormat = useDesktopStore((s) => s.mediaViewerSettings.dateFormat);
  const commitStarRating = useMediaItemStarRatingChange();
  const onStarRatingChangeForPath = useCallback(
    (path: string) => (next: number) => {
      void commitStarRating(path, next);
    },
    [commitStarRating],
  );
  const items = rows.map((row) => {
    const meta = lookupMediaMetadataByItemId<DesktopMediaItemMetadata>(row.path, mediaMetadataByItemId);
    const mediaType: "image" | "video" =
      meta?.mediaKind === "video" || inferMediaTypeFromPath(row.path) === "video" ? "video" : "image";
    const starRating = typeof meta?.starRating === "number" ? meta.starRating : null;
    return { row, meta, mediaType, starRating };
  });

  if (viewMode === "grid") {
    return (
      <div className="min-h-0 min-w-0 flex-1 px-2 pb-2">
        <MediaThumbnailGrid
          items={items.map(({ row, mediaType, starRating }) => ({
            id: row.path,
            title: row.name,
            imageUrl: toFileUrl(row.path),
            starRating,
            onStarRatingChange: onStarRatingChangeForPath(row.path),
            starRatingShowRejected: false,
            mediaType,
          }))}
          onItemClick={onOpen}
          showActionsMenu={false}
          priorityCount={24}
          scrollable={false}
        />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-2 overflow-visible p-4 lg:grid-cols-2 lg:gap-3">
      {items.map(({ row, meta, mediaType, starRating }, index) => (
        <DesktopMediaItemListRow
          key={row.path}
          title={row.name}
          onRowClick={() => onOpen(index)}
          metadataLine={formatPhotoTakenListLabel(
            meta?.photoTakenAt ?? null,
            meta?.fileCreatedAt ?? null,
            meta?.photoTakenPrecision ?? null,
            dateFormat,
          )}
          extraLines={[`Similarity: ${formatImageSimilarityPercent(row.score)}`]}
          filePath={row.path}
          mediaType={mediaType}
          starRating={starRating}
          onStarRatingChange={onStarRatingChangeForPath(row.path)}
          starRatingShowRejected={false}
          thumbnail={renderListThumbnail(toFileUrl(row.path), row.name, mediaType)}
        />
      ))}
    </div>
  );
}
