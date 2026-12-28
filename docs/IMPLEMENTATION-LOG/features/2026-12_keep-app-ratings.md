# Keep ratings made in the app

Status: built, 2026-12-27

## Problem

A scan took the star rating from the file. With write-back off, or when saving into the file had failed, a rating made in the app was lost as soon as the file changed. A photo that was moved between two scans could also lose its rating, and another photo that got the name of a removed one could take it over.

## Solution

- Migration `034_star_rating_origin` stores who made a rating (`star_rating_origin`), the rating last read from the file (`file_star_rating`), and whether the user should look at it (`star_rating_review`). `electron/lib/resolve-star-rating.ts` holds the rules.
- The scan result and **Insights → Ratings to review** show photos whose file got a different rating, and failed saves. The user keeps their own rating or takes the one from the file, for one photo or for all.
- `electron/db/removed-photo.ts` finds the entry of a moved photo by its content. When another photo has the name of a removed one, the old entry is set aside with everything the user did to it, and is found again when its photo comes back.
- A full scan marks photos in folders without files as removed. Before, it skipped such folders. A folder that cannot be read is left alone.

The product rules are BR-15 to BR-19 in [Star rating](../../PRODUCT-FEATURES/01-library-browsing-and-media-viewer/05-star-rating.md).

## Overlapping scans

Adding a folder starts a scan of its own, so two scans can work on the same photo. Repeating the end-to-end tests under load showed that this could cost a rating:

- A scan stored a file that had been moved or replaced since it was listed. The file is now checked again before its content decides which photo it is.
- A moved photo was added without its content hash. The next scan now still looks for its old entry, unless the user has already rated or tagged the new one, or put it in an album.
- Two scans added the same photo, and its source got an ID that was never stored. That blocked every later move to this path. Such sources of older versions are deleted when a photo moves there.

## Files that take each other's names

After files are renumbered, or two of them swap names, a name belongs to another photo than before. `electron/db/plan-name-changes.ts` compares the stored content of all changed files with the content on the disk before any entry is updated, and `apply-name-changes.ts` gives each entry the new name of its photo in one transaction. This does not need file IDs, so it also works on drives without them. A photo that lost its name and is not found is set aside like a removed one.

- When only a part of the library is scanned, photos of other folders whose content turned up in it are compared too.
- Opening a folder scans only its own files. Photos in its subfolders do not count as missing then.
- `isVersionOf` decides whether new content is an edited version or another photo. The capture time decides when both files have one. Otherwise, and for photos of the same second, the names do. Files with the same width and height and nearly the same size (within 64 KB) are the same picture with a corrected capture time.
- When a photo was copied and then edited, the entry stays with the edited photo.
- When an edited copy replaces its original (`a-edited.jpg` renamed to `a.jpg`), one entry gets the albums and tags of both, and the rating made in the app. If both were rated in the app, the original's rating stays.
- A file above 128 MB has no content hash in its first scan. Its exact size and modification time identify it instead.

## Limits

- A photo counts as moved only when its old place can be checked. While its drive is not connected, the copy is a new photo. A later scan does not join the two.
- On Windows, drives are told apart by their ID. On macOS and Linux an external drive can get another ID each time, so there the app only checks whether the old folder, or one above it, exists.
- A new photo that is saved over an old one, with content the app has never seen, looks the same as an edited photo. It keeps the old entry and its rating.
- A photo that is renamed to a used name and edited before the next scan cannot be told apart from an edit either.
- When a photo has taken a used name and is rated before a scan reads it, that rating goes to the entry of the photo that had the name before.
- When an edited copy replaces its original and both have named people, those of the copy have to be named again.
- When a file was saved again with another capture time and a size that differs by more than 64 KB, it counts as another photo. Two photos with the same width and height and closer sizes can be taken for one.
- A rated photo that is moved over an identical, unrated file keeps its rating only in the removed entry.
- Two files with the same size and the same modification time that swap names are only noticed by a full scan.
- When AI analysis runs on moved photos before a scan has read them, the next scan brings back their old entries. Ratings, albums and people are kept, but the photos are analyzed again if the old entries had no AI results.
- A file above 128 MB whose modification time changes while it is moved is a new file, unless its file ID stays the same.
