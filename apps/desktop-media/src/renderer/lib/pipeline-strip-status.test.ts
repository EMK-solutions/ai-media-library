import { describe, expect, it } from "vitest";
import { FOLDER_STATUS_JOBS } from "../../shared/folder-status";
import { stripJobs } from "./pipeline-strip-status";

const PHOTO_JOBS = ["semantic", "face", "photo", "rotation"];
const withGps = (total: number): { geo: { done: number; failed: number; total: number } } => ({
  geo: { done: 0, failed: 0, total },
});

const BASE = {
  jobs: FOLDER_STATUS_JOBS,
  imagesCount: 0,
  videosCount: 0,
  facesInVideos: true,
  progress: withGps(0),
} satisfies Parameters<typeof stripJobs>[0];

describe("stripJobs", () => {
  it.each<[string, Partial<Parameters<typeof stripJobs>[0]>, string[]]>([
    ["only photos", { imagesCount: 3 }, PHOTO_JOBS],
    ["only videos", { videosCount: 2 }, ["face", "speech"]],
    ["only videos and faces only in photos", { videosCount: 2, facesInVideos: false }, ["speech"]],
    ["photos and videos", { imagesCount: 3, videosCount: 2, facesInVideos: false }, [...PHOTO_JOBS, "speech"]],
    ["photos without known counts", { imagesCount: 3, progress: null }, PHOTO_JOBS],
    ["photos with GPS", { imagesCount: 3, progress: withGps(1) }, [...PHOTO_JOBS, "geo"]],
    ["a video with GPS", { videosCount: 1, progress: withGps(1) }, ["face", "speech", "geo"]],
    ["jobs that are off", { imagesCount: 3, videosCount: 2, jobs: ["speech", "photo"] }, ["photo", "speech"]],
    ["no selected job", { imagesCount: 3, videosCount: 2, jobs: [] }, []],
    ["nothing in the folder", { progress: withGps(1) }, []],
  ])("%s", (_name, args, expected) => {
    expect(stripJobs({ ...BASE, ...args })).toEqual(expected);
  });
});
