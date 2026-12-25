import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import type { FaceDetectionMediaScope } from "../../lib/face-detection-run-scope";
import { PopoverMenu, PopoverMenuItem, PopoverMenuLabel } from "../popover-menu";
import { UI_TEXT } from "../../lib/ui-text";
import { JobActionButton, jobActionState } from "./JobActionButton";

export function FaceDetectionPlayMenu({
  disabled,
  pending,
  queued,
  onChoose,
}: {
  disabled: boolean;
  pending: boolean;
  queued: boolean;
  onChoose: (scope: FaceDetectionMediaScope) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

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
    <div className="flex shrink-0" ref={wrapRef}>
      <JobActionButton
        ariaLabel={UI_TEXT.faceDetectionRun}
        title={UI_TEXT.faceDetectionPlayMenuTitle}
        state={jobActionState({ pending, queued })}
        disabled={disabled}
        menuOpen={open}
        onClick={() => setOpen((value) => !value)}
      />
      {open ? (
        <PopoverMenu anchored="start" label={UI_TEXT.faceDetectionPlayMenuTitle} className="min-w-[220px]">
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
