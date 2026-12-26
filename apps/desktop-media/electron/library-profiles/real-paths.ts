import fs from "node:fs/promises";

/** A server that is off can take much longer to answer. */
const REAL_PATH_TIMEOUT_MS = 2000;

/**
 * An unfinished call cannot be stopped, and each one holds one of the 4 file threads of Node.
 * With two of them at most, all other file work of the app goes on.
 */
const MAX_OPEN_CALLS = 2;

interface Lookup {
  /** For a folder that is being added. It starts before the folders of other libraries. */
  isUrgent: boolean;
  /** `null` while it waits for a free slot. */
  startedAt: number | null;
  waiters: number;
  result: Promise<string | null>;
  finish: (realPath: string | null) => void;
}

/** Queued and open lookups by folder, for all checks of the app. A finished one is removed, because links change. */
const lookups = new Map<string, Lookup>();

function startTimesOfOpenCalls(): number[] {
  return [...lookups.values()].map((lookup) => lookup.startedAt).filter((startedAt) => startedAt !== null);
}

async function run(folder: string, lookup: Lookup): Promise<void> {
  lookup.startedAt = performance.now();
  const realPath = await fs.realpath(folder).catch(() => null);
  lookups.delete(folder);
  lookup.finish(realPath);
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

function requestLookup(folder: string, isUrgent: boolean): Lookup {
  let lookup = lookups.get(folder);
  if (lookup === undefined) {
    let finish: Lookup["finish"] = () => undefined;
    const result = new Promise<string | null>((resolve) => {
      finish = resolve;
    });
    lookup = { isUrgent, startedAt: null, waiters: 0, result, finish };
    lookups.set(folder, lookup);
  }
  lookup.isUrgent ||= isUrgent;
  startQueued();
  return lookup;
}

/** Waits for the lookup, but not longer than `delayMs`. */
async function waitFor(lookup: Lookup, delayMs: number): Promise<{ realPath: string | null } | "too-late"> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<"too-late">((resolve) => {
    timer = setTimeout(() => resolve("too-late"), delayMs);
  });
  const answer = await Promise.race([lookup.result.then((realPath) => ({ realPath })), timeout]);
  clearTimeout(timer);
  return answer;
}

/**
 * The folder behind links and mapped drives. `null` when it cannot be found, or not in time.
 * The time counts from the start of the call, so a call that ran out of time is not waited for again.
 * A queued lookup gives up when all open calls ran out of time, because then no slot is about to be free.
 * Never throws.
 */
export async function findRealPath(folder: string, isUrgent: boolean): Promise<string | null> {
  const lookup = requestLookup(folder, isUrgent);
  const requestedAt = performance.now();
  lookup.waiters += 1;
  try {
    for (;;) {
      const startedAt = lookup.startedAt ?? Math.max(...startTimesOfOpenCalls());
      const remainingMs = Math.min(requestedAt, startedAt) + REAL_PATH_TIMEOUT_MS - performance.now();
      if (remainingMs <= 0) {
        return null;
      }
      // While a queued lookup waits, it or another call can start, so the time is looked at again.
      const answer = await waitFor(lookup, remainingMs);
      if (answer !== "too-late") {
        return answer.realPath;
      }
    }
  } finally {
    lookup.waiters -= 1;
    // Nobody needs a queued lookup without a waiter. It would only take a slot later.
    if (lookup.waiters === 0 && lookup.startedAt === null) {
      lookups.delete(folder);
    }
  }
}
