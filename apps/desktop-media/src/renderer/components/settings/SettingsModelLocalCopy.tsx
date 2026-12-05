import { useEffect, useState, type ReactElement } from "react";
import { QWEN_TEXT_EMBED_LABEL, WHISPER_SPEECH_MODEL_LABEL } from "../../../shared/ai-model-download-labels";
import { modelLocalCopyStatusLine } from "../../lib/model-local-copy-status";
import { useDesktopStore } from "../../stores/desktop-store";

type ModelKind = "speech" | "text-embedding";

const MODEL_LABEL: Record<ModelKind, string> = {
  speech: WHISPER_SPEECH_MODEL_LABEL,
  "text-embedding": QWEN_TEXT_EMBED_LABEL,
};

export function SettingsModelLocalCopy({
  kind,
  onDownload,
}: {
  kind: ModelKind;
  onDownload: (forceRefresh: boolean) => void;
}): ReactElement {
  const recent = useDesktopStore((state) => state.pipelineRecent);
  const modelLabel = MODEL_LABEL[kind];
  const [hasLocalCopy, setHasLocalCopy] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const read = kind === "speech"
      ? window.desktopApi.getSpeechModelCacheStatus()
      : window.desktopApi.getTextEmbeddingModelCacheStatus();
    void read.then((status) => {
      if (!cancelled) setHasLocalCopy(status.hasLocalCopy);
    }).catch(() => {
      if (!cancelled) setHasLocalCopy(false);
    });
    return () => {
      cancelled = true;
    };
  }, [kind, recent]);

  const deleteCopy = (): void => {
    setBusy(true);
    const remove = kind === "speech"
      ? window.desktopApi.deleteSpeechModelLocalCopy()
      : window.desktopApi.deleteTextEmbeddingModelLocalCopy();
    void remove.then((status) => {
      setHasLocalCopy(status.hasLocalCopy);
    }).catch(() => {
      setHasLocalCopy(false);
    }).finally(() => {
      setBusy(false);
    });
  };

  return (
    <div role="group" aria-label={modelLabel} className="rounded-md border border-border/70 bg-background/40 p-3">
      <p className="m-0 text-sm text-muted-foreground">{modelLocalCopyStatusLine(modelLabel, hasLocalCopy)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {hasLocalCopy ? (
          <button
            type="button"
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-sm text-foreground hover:bg-accent disabled:opacity-50"
            disabled={busy}
            onClick={() => onDownload(true)}
          >
            Download again
          </button>
        ) : (
          <button
            type="button"
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            disabled={busy}
            onClick={() => onDownload(false)}
          >
            Download
          </button>
        )}
        {hasLocalCopy ? (
          <button
            type="button"
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-sm text-foreground hover:bg-accent disabled:opacity-50"
            disabled={busy}
            onClick={deleteCopy}
          >
            Delete local copy
          </button>
        ) : null}
      </div>
    </div>
  );
}
