import { useEffect, useState } from "react";
import type { DatabaseStartupProgressEvent } from "../../shared/database-startup";
import { databaseStartupStageLabel } from "../../shared/database-startup";
import type { DesktopApi } from "../../shared/ipc";

const openingStatus = (): DatabaseStartupProgressEvent => ({
  stage: "opening",
  label: databaseStartupStageLabel("opening"),
});

let status: DatabaseStartupProgressEvent = openingStatus();
const listeners = new Set<(event: DatabaseStartupProgressEvent) => void>();
let readySettled = false;
let markReady: () => void = () => undefined;
let readyPromise = createReadyPromise();
let bound = false;

function createReadyPromise(): Promise<void> {
  readySettled = false;
  return new Promise<void>((resolve) => {
    markReady = () => {
      if (readySettled) return;
      readySettled = true;
      resolve();
    };
  });
}

export function getDatabaseStartupStatus(): DatabaseStartupProgressEvent {
  return status;
}

export function whenDatabaseReady(): Promise<void> {
  return readyPromise;
}

export function publishDatabaseStartupProgress(event: DatabaseStartupProgressEvent): void {
  status = event;
  if (event.stage === "ready") {
    markReady();
  }
  for (const listener of listeners) {
    listener(event);
  }
}

export function subscribeDatabaseStartupProgress(
  listener: (event: DatabaseStartupProgressEvent) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function bindDatabaseStartupProgress(
  api: Pick<DesktopApi, "onDatabaseStartupProgress" | "getDatabaseStartupStatus">,
): void {
  if (bound) return;
  bound = true;
  api.onDatabaseStartupProgress(publishDatabaseStartupProgress);
  void api.getDatabaseStartupStatus().then((event) => {
    publishDatabaseStartupProgress(event);
  }).catch(() => undefined);
}

export function useDatabaseStartupStatus(): DatabaseStartupProgressEvent {
  const [current, setCurrent] = useState<DatabaseStartupProgressEvent>(() => getDatabaseStartupStatus());
  useEffect(() => {
    const unsubscribe = subscribeDatabaseStartupProgress(setCurrent);
    setCurrent(getDatabaseStartupStatus());
    return unsubscribe;
  }, []);
  return current;
}

export function __resetDatabaseStartupGateForTesting(): void {
  status = openingStatus();
  listeners.clear();
  bound = false;
  readyPromise = createReadyPromise();
}
