import fs from "node:fs/promises";
import { toFileId } from "../lib/file-stats";

/** A server that is off can take much longer to answer. */
const LOOKUP_TIMEOUT_MS = 2000;

/**
 * An unfinished call cannot be stopped, and each one holds one of the 4 file threads of Node.
 * With two of them at most, all other file work of the app goes on.
 */
const MAX_OPEN_CALLS = 2;

interface Lookup {
  call: () => Promise<string>;
  /** For a folder that is being added. It starts before the folders of other libraries. */
  isUrgent: boolean;
  /** `null` while it waits for a free slot. */
  startedAt: number | null;
  waiters: number;
  result: Promise<string | null>;
  finish: (answer: string | null) => void;
}

/** Queued and open lookups, for all checks of the app. A finished one is removed, because links change. */
const lookups = new Map<string, Lookup>();

function startTimesOfOpenCalls(): number[] {
  return [...lookups.values()].map((lookup) => lookup.startedAt).filter((startedAt) => startedAt !== null);
}

async function run(key: string, lookup: Lookup): Promise<void> {
  lookup.startedAt = performance.now();
  const answer = await lookup.call().catch(() => null);
  lookups.delete(key);
  lookup.finish(answer);
  startQueued();
}

function startQueued(): void {
  while (startTimesOfOpenCalls().length < MAX_OPEN_CALLS) {
    const queued = [...lookups].filter(([, lookup]) => lookup.startedAt === null);
    const next = queued.find(([, lookup]) => lookup.isUrgent) ?? queued[0];
    if (next === undefined) {
      return;
    }
    void run(...next);
  }
}

function requestLookup(key: string, call: Lookup["call"], isUrgent: boolean): Lookup {
  let lookup = lookups.get(key);
  if (lookup === undefined) {
    let finish: Lookup["finish"] = () => undefined;
    const result = new Promise<string | null>((resolve) => {
      finish = resolve;
    });
    lookup = { call, isUrgent, startedAt: null, waiters: 0, result, finish };
    lookups.set(key, lookup);
  }
  lookup.isUrgent ||= isUrgent;
  startQueued();
  return lookup;
}

/** Waits for the lookup, but not longer than `delayMs`. */
async function waitFor(lookup: Lookup, delayMs: number): Promise<{ value: string | null } | "too-late"> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<"too-late">((resolve) => {
    timer = setTimeout(() => resolve("too-late"), delayMs);
  });
  const answer = await Promise.race([lookup.result.then((value) => ({ value })), timeout]);
  clearTimeout(timer);
  return answer;
}

/**
 * `null` when the call fails or does not answer in time.
 * The time counts from the start of the call, so a call that ran out of time is not waited for again.
 * A queued lookup gives up when all open calls ran out of time, because then no slot is about to be free.
 * Never throws.
 */
async function lookUp(key: string, call: Lookup["call"], isUrgent: boolean): Promise<string | null> {
  const lookup = requestLookup(key, call, isUrgent);
  const requestedAt = performance.now();
  lookup.waiters += 1;
  try {
    for (;;) {
      const startedAt = lookup.startedAt ?? Math.max(...startTimesOfOpenCalls());
      const remainingMs = Math.min(requestedAt, startedAt) + LOOKUP_TIMEOUT_MS - performance.now();
      if (remainingMs <= 0) {
        return null;
      }
      // While a queued lookup waits, it or another call can start, so the time is looked at again.
      const answer = await waitFor(lookup, remainingMs);
      if (answer !== "too-late") {
        return answer.value;
      }
    }
  } finally {
    lookup.waiters -= 1;
    // Nobody needs a queued lookup without a waiter. It would only take a slot later.
    if (lookup.waiters === 0 && lookup.startedAt === null) {
      lookups.delete(key);
    }
  }
}

const realPathKey = (folder: string): string => `real path of ${folder}`;

/** The folder behind links and mapped drives. `null` when it cannot be found, or not in time. Never throws. */
export function findRealPath(folder: string, isUrgent: boolean): Promise<string | null> {
  return lookUp(realPathKey(folder), () => fs.realpath(folder), isUrgent);
}

async function readFolderId(folder: string): Promise<string> {
  // An ordinary number is rounded, and then different folders can look like the same one.
  const { dev, ino } = await fs.stat(folder, { bigint: true });
  const id = toFileId(ino);
  if (id === null) throw new Error("This drive has no folder identities.");
  return `${dev}:${id}`;
}

/**
 * What identifies each of `paths`, also when a network folder has two names. They are `folder` and the
 * folders above it. `null` for each one that is not known in time. When the real path of `folder` is still
 * being looked up, its drive does not answer. Then nothing is asked, because that would take the second slot.
 * Never throws.
 */
export function findFolderIds(
  folder: string,
  paths: readonly string[],
  isUrgent: boolean,
): Promise<Array<string | null>> {
  // Without a time limit: a call that had to wait for a slot started later than its caller asked.
  const isHanging = (lookups.get(realPathKey(folder))?.startedAt ?? null) !== null;
  return Promise.all(
    paths.map((path) => (isHanging ? null : lookUp(`identity of ${path}`, () => readFolderId(path), isUrgent))),
  );
}
