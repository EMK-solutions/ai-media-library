import { Hourglass, Loader2, Play } from "lucide-react";
import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import type { FaceDetectionMediaScope } from "../../lib/face-detection-run-scope";
import { cn } from "../../lib/cn";
import { summaryCardPopoverClass } from "./summary-card-popover";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryStatusTone } from "./summary-card-types";

export function FaceDetectionPlayMenu({
  tone,
  disabled,
  pending,
  queued,
  onChoose,
}: {
  tone: SummaryStatusTone;
  disabled: boolean;
  pending: boolean;
  queued: boolean;
  onChoose: (scope: FaceDetectionMediaScope) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const color =
    tone === "amber"
      ? "text-warning"
      : tone === "red"
        ? "text-destructive"
        : tone === "green"
          ? "text-muted-foreground hover:text-success"
          : "text-muted-foreground hover:text-foreground";

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (event: MouseEvent): void => {
      const el = wrapRef.current;
      if (el && !el.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return (): void => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative flex shrink-0" ref={wrapRef}>
      <button
        type="button"
        className={cn(
          "inline-flex h-10 w-10 shrink-0 appearance-none items-center justify-center border-0 bg-transparent p-0 shadow-none outline-none ring-0 transition-transform duration-150 ease-out hover:scale-125 disabled:cursor-not-allowed disabled:opacity-50",
          color,
        )}
        title={UI_TEXT.faceDetectionPlayMenuTitle}
        aria-label={UI_TEXT.faceDetectionPlayMenuTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((value) => !value);
        }}
      >
        {pending ? (
          <Loader2 size={25} className="animate-spin" aria-hidden="true" />
        ) : queued ? (
          <Hourglass size={25} aria-hidden="true" />
        ) : (
          <Play size={25} aria-hidden="true" />
        )}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={UI_TEXT.faceDetectionPlayMenuTitle}
          className={cn(summaryCardPopoverClass, "min-w-[220px]")}
        >
          <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {UI_TEXT.faceDetectionPlayMenuTitle}
          </div>
          <MenuItem label={UI_TEXT.faceDetectionImagesOnly} onChoose={() => choose("images")} />
          <MenuItem label={UI_TEXT.faceDetectionImagesAndVideos} onChoose={() => choose("both")} />
          <MenuItem label={UI_TEXT.faceDetectionVideosOnly} onChoose={() => choose("videos")} />
        </div>
      ) : null}
    </div>
  );

  function choose(scope: FaceDetectionMediaScope): void {
    onChoose(scope);
    setOpen(false);
  }
}

function MenuItem({ label, onChoose }: { label: string; onChoose: () => void }): ReactElement {
  return (
    <button
      type="button"
      role="menuitem"
      className="flex w-full cursor-pointer border-0 bg-transparent px-3 py-2 text-left text-sm text-foreground hover:bg-accent hover:text-accent-foreground"
      onClick={onChoose}
    >
      {label}
    </button>
  );
}
