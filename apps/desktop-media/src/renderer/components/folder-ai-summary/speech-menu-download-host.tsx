import { useSyncExternalStore, type ReactElement } from "react";
import { SpeechModelDownloadDialog } from "./SpeechModelDownloadDialog";

/** Download confirm opened from the folder menu, kept alive after that menu closes. */
export interface SpeechMenuDownloadRequest {
  speechMissing: boolean;
  offerTextEmbed: boolean;
  excludeTextEmbedByDefault: boolean;
  onConfirm: (excludeTextEmbed: boolean) => void;
}

let current: SpeechMenuDownloadRequest | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function requestSpeechMenuDownload(request: SpeechMenuDownloadRequest): void {
  current = request;
  emit();
}

export function clearSpeechMenuDownload(): void {
  current = null;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): SpeechMenuDownloadRequest | null {
  return current;
}

export function useIsSpeechMenuDownloadAsked(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot) !== null;
}

/** Renders the folder-menu download dialog outside the menu so it survives menu close. */
export function SpeechMenuDownloadHost(): ReactElement | null {
  const request = useSyncExternalStore(subscribe, getSnapshot);
  if (!request) return null;
  return (
    <SpeechModelDownloadDialog
      speechMissing={request.speechMissing}
      offerTextEmbed={request.offerTextEmbed}
      excludeTextEmbedByDefault={request.excludeTextEmbedByDefault}
      onCancel={clearSpeechMenuDownload}
      onConfirm={(excludeTextEmbed) => {
        const confirm = request.onConfirm;
        clearSpeechMenuDownload();
        confirm(excludeTextEmbed);
      }}
    />
  );
}
