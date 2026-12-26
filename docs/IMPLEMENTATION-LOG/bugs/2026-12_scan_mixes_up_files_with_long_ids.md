# The folder scan could mix up two files on Windows

Status: fixed, 2026-12-26

## Problem

The scan recognises a moved file by its volume and file ID. The ID was read with an ordinary `fs.stat`, which gives a JavaScript number. Windows IDs are often above 2^53, where such numbers are rounded, so two different files could get the same ID. The scan then took the second file for the first one moved and gave it the catalog entry of the first: ratings, faces, descriptions and albums.

A drive that gives no file IDs (0 or all bits set for every file) had the same problem.

## Fix

- `electron/lib/file-stats.ts` reads the ID as a bigint. The two values for "no ID" never match. Times are calculated as in Node, so no file looks changed after the update.
- Migration `033_exact_file_ids` puts `~` before the rounded IDs that are already stored, because such a number can be the exact ID of another file. When a scan reads the file, it finds it by its path and stores the exact ID.
- A marked ID is only a hint. A file at a new path is followed by it when size, time and content are the same, the old path is free, and only one stored file fits. For files above 128 MB, and when no content hash was stored, size and time decide: the scan does not hash large files at this point, and their stored hash can be out of date. So a photo that is renamed right after the update keeps its history.

## Limits

- Entries that were mixed up before stay as they are, because nothing recorded shows which ones they are.
- A file with a marked ID that is moved and edited before a scan reads it again is treated as a new file. So are exact copies with the same marked ID that are all moved before that.
