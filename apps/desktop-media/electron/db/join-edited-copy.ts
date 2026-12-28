import { getDesktopDatabase } from "./client";
import { isVersionOf, type CatalogPhoto, type NameChange } from "./plan-name-changes";
import { setRemovedPhotoAside } from "./removed-photo";

interface UserData {
  hasAlbumsOrTags: boolean;
  hasPeople: boolean;
}

function readUserData(mediaItemId: string): UserData {
  const row = getDesktopDatabase()
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM media_album_items WHERE media_item_id = @id)
           OR EXISTS (SELECT 1 FROM media_item_tags WHERE media_item_id = @id) AS hasAlbumsOrTags,
         EXISTS (SELECT 1 FROM media_face_instances WHERE media_item_id = @id AND tag_id IS NOT NULL) AS hasPeople`,
    )
    .get({ id: mediaItemId }) as { hasAlbumsOrTags: number; hasPeople: number };
  return { hasAlbumsOrTags: row.hasAlbumsOrTags === 1, hasPeople: row.hasPeople === 1 };
}

/**
 * When an edited copy replaced its original, one entry must get what the user did to both. Named people belong to
 * faces found in one file and cannot be joined, so the entry that has them is kept, the original's first.
 */
export function chooseEntry({ photo, replaces }: NameChange): "copy" | "original" | "not a copy" {
  if (!replaces || !isVersionOf(replaces, photo, false)) return "not a copy";
  const [copy, original] = [readUserData(photo.id), readUserData(replaces.id)];
  const isUsed = (data: UserData, { starRating }: CatalogPhoto): boolean =>
    data.hasAlbumsOrTags || data.hasPeople || !!starRating;
  // The user removed the original long ago, and worked with the copy since then.
  if (replaces.isRemoved && isUsed(copy, photo)) return "not a copy";
  if (!isUsed(original, replaces)) return "copy";
  return copy.hasPeople && !original.hasPeople ? "copy" : "original";
}

/** Adds the albums and tags of one entry to another one. */
function joinAlbumsAndTags(fromId: string, toId: string): void {
  const db = getDesktopDatabase();
  const ids = { fromId, toId };
  db.prepare(
    `INSERT OR IGNORE INTO media_album_items (id, library_id, media_album_id, media_item_id, position, created_at)
     SELECT lower(hex(randomblob(16))), library_id, media_album_id, @toId, position, created_at
     FROM media_album_items WHERE media_item_id = @fromId`,
  ).run(ids);
  db.prepare(
    `INSERT OR IGNORE INTO media_item_tags (id, library_id, media_item_id, tag_id, source, confidence, created_at, updated_at)
     SELECT lower(hex(randomblob(16))), library_id, @toId, tag_id, source, confidence, created_at, updated_at
     FROM media_item_tags WHERE media_item_id = @fromId`,
  ).run(ids);
  db.prepare(`UPDATE media_albums SET cover_media_item_id = @toId WHERE cover_media_item_id = @fromId`).run(ids);
}

/** Moves what the user did to the copy into the entry of the original, whose name the copy has now. */
export function joinIntoOriginal(copy: CatalogPhoto, original: CatalogPhoto, libraryId: string): void {
  joinAlbumsAndTags(copy.id, original.id);
  // A rating that was made in the app stays. One from the old file is gone with that file.
  getDesktopDatabase()
    .prepare(
      `UPDATE media_items SET (star_rating, star_rating_origin, file_star_rating, star_rating_review) =
         (SELECT star_rating, star_rating_origin, file_star_rating, star_rating_review FROM media_items WHERE id = @copyId)
       WHERE id = @originalId AND (COALESCE(star_rating, 0) = 0 OR star_rating_origin = 'file')
         AND EXISTS (SELECT 1 FROM media_items WHERE id = @copyId AND star_rating > 0)`,
    )
    .run({ copyId: copy.id, originalId: original.id });
  // Another photo can have the name of the copy now, and must not get its entry.
  if (!copy.sourcePath.includes("#removed-")) {
    setRemovedPhotoAside({ id: copy.id, sourcePath: copy.sourcePath, libraryId });
  }
}

/** Moves what the user did to the original into the entry of the copy. */
export function joinIntoCopy(copy: CatalogPhoto, original: CatalogPhoto): void {
  joinAlbumsAndTags(original.id, copy.id);
  // The rating in the file is still the one of the copy. The user can compare them in the review list.
  getDesktopDatabase()
    .prepare(
      `UPDATE media_items SET star_rating = o.star_rating, star_rating_origin = 'app',
         star_rating_review = CASE WHEN COALESCE(media_items.file_star_rating, 0) NOT IN (0, o.star_rating)
           THEN 'file-changed' END
       FROM (SELECT star_rating, star_rating_origin FROM media_items WHERE id = @originalId) o
       WHERE media_items.id = @copyId AND o.star_rating > 0 AND o.star_rating_origin IS NOT 'file'`,
    )
    .run({ copyId: copy.id, originalId: original.id });
}
