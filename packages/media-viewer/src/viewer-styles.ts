import type { CSSProperties } from "react";

/*
 * The TV page uses the viewer without the app's variables and without Tailwind. Each fallback below is the
 * color of the TV page, so change it only when the TV page should change.
 */

/** Behind the photo. */
export const viewerBg = "hsl(var(--sidebar-background, 222 47% 11%) / 1)";
/** Controls over a photo. */
const controlBg = "hsl(var(--sidebar-background, 222.2 47.4% 11.2%) / 0.72)";
const controlBorder = "1px solid hsl(var(--border, 215 20.2% 65.1% / 0.4))";
const controlText = "hsl(var(--foreground, 210 40% 98%))";

export const DEFAULT_MAX_IMAGE_UPSCALE_FACTOR = 1.5;
export const DEFAULT_COVER_ASPECT_MISMATCH_THRESHOLD = 0.15;

export type ThumbSize = "auto" | "normal" | "large" | "tv";

export const THUMB_DIMENSIONS: Record<"normal" | "large" | "tv", { railWidth: number; slideHeight: number }> = {
  normal: { railWidth: 140, slideHeight: 90 },
  large: { railWidth: 210, slideHeight: 135 },
  /** Wider rail for 10-foot / Smart TV viewing distance. */
  tv: { railWidth: 280, slideHeight: 160 },
};

export type FrameSize = { width: number; height: number };
export type ImageNaturalSize = { width: number; height: number };
export type MainImageFitResult = {
  style: CSSProperties;
  mode: "contain" | "cover" | "capped-contain";
  containScale?: number;
  aspectRatioMismatch?: number;
  naturalWidth?: number;
  naturalHeight?: number;
};

export const viewerStyles: Record<string, CSSProperties> = {
  overlay: {
    position: "fixed",
    inset: 0,
    zIndex: 2147483647,
    display: "flex",
    background: viewerBg,
  },
  shell: {
    display: "grid",
    width: "100%",
    height: "100%",
    overflow: "hidden",
  },
  thumbsRail: {
    height: "100%",
    padding: 10,
    borderRight: "1px solid hsl(var(--border, 215 20.2% 65.1% / 0.25))",
    boxSizing: "border-box",
    background: "hsl(var(--sidebar-background, 222.2 47.4% 11.2% / 0.7))",
    overflow: "hidden",
  },
  thumbSlide: {
    width: "100%",
    overflow: "hidden",
    borderRadius: 6,
    boxSizing: "border-box",
  },
  thumbSlideActive: {
    // In the app this is the dark gap between the photo and the blue line of `ACTIVE_THUMB_CLASS`. On the TV page
    // it is the blue line.
    boxShadow: "0 0 0 2px hsl(var(--sidebar-background, 217 91% 60%) / 1)",
  },
  thumbButtonActive: {
    opacity: 1,
  },
  thumbImage: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  main: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    minWidth: 0,
    minHeight: 0,
    background: viewerBg,
  },
  mainImageWrap: {
    width: "100%",
    height: "100%",
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: viewerBg,
  },
  mainImage: {
    maxWidth: "100%",
    maxHeight: "100%",
    objectFit: "contain",
  },
  controlsOverlay: {
    position: "absolute",
    inset: 0,
    zIndex: 50,
    pointerEvents: "none",
  },
  controlsRegion: {
    position: "relative",
    height: "100%",
  },
  topBar: {
    position: "absolute",
    top: 12,
    left: 0,
    right: 0,
    zIndex: 50,
    pointerEvents: "none",
  },
  controls: {
    display: "flex",
    gap: 8,
    pointerEvents: "auto",
  },
  controlsLeft: {
    position: "absolute",
    left: 12,
    top: 0,
  },
  controlsRight: {
    position: "absolute",
    right: 12,
    top: 0,
  },
  button: {
    border: controlBorder,
    borderRadius: 8,
    width: 36,
    height: 36,
    background: controlBg,
    color: controlText,
    cursor: "pointer",
    fontSize: 16,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1,
  },
  navButton: {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    width: 42,
    height: 42,
    borderRadius: 8,
    border: controlBorder,
    background: controlBg,
    color: controlText,
    cursor: "pointer",
    zIndex: 35,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 18,
    pointerEvents: "auto",
  },
  navLeft: {
    left: 14,
  },
  navRight: {
    right: 14,
  },
  infoPanelContent: {
    position: "absolute",
    inset: 0,
    zIndex: 40,
    overflow: "auto",
    background: viewerBg,
  },
  srOnly: {
    position: "absolute",
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: "hidden",
    clip: "rect(0, 0, 0, 0)",
    whiteSpace: "nowrap",
    border: 0,
  },
};
