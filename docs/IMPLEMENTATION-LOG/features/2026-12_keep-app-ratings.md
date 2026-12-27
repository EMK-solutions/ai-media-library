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

## Limits

- A photo counts as moved only when its old place can be checked. While its drive is not connected, the copy is a new photo. A later scan does not join the two.
- On Windows, drives are told apart by their ID. On macOS and Linux an external drive can get another ID each time, so there the app only checks whether the old folder, or one above it, exists.
- Two photos that swap names between two scans, or a photo that takes the name of one deleted since the last scan, can still be mixed up.
- When AI analysis runs on moved photos before a scan has read them, the next scan brings back their old entries. Ratings, albums and people are kept, but the photos are analyzed again if the old entries had no AI results.
- Files above 128 MB get no content hash in the first scan, so they are found again only by their file ID.
