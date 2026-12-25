import { Hourglass, Loader2, Play } from "lucide-react";
import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import type { FaceDetectionMediaScope } from "../../lib/face-detection-run-scope";
import { cn } from "../../lib/cn";
import { PopoverMenu, PopoverMenuItem, PopoverMenuLabel } from "../popover-menu";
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
          "inline-flex h-10 w-10 shrink-0 appearance-none items-center justify-center border-0 bg-transparent p-0 shadow-none outline-hidden ring-0 transition-transform duration-150 ease-out hover:scale-125 disabled:cursor-not-allowed disabled:opacity-50",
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
        <PopoverMenu anchored label={UI_TEXT.faceDetectionPlayMenuTitle} className="min-w-[220px]">
          <PopoverMenuLabel emphasis>{UI_TEXT.faceDetectionPlayMenuTitle}</PopoverMenuLabel>
          <PopoverMenuItem label={UI_TEXT.faceDetectionImagesOnly} onClick={() => choose("images")} />
          <PopoverMenuItem label={UI_TEXT.faceDetectionImagesAndVideos} onClick={() => choose("both")} />
          <PopoverMenuItem label={UI_TEXT.faceDetectionVideosOnly} onClick={() => choose("videos")} />
        </PopoverMenu>
      ) : null}
    </div>
  );

  function choose(scope: FaceDetectionMediaScope): void {
    onChoose(scope);
    setOpen(false);
  }
}
