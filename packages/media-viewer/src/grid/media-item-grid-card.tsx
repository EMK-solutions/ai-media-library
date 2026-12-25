"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { MediaItemStarRating } from "./media-item-star-rating";
import { cleanupReorderDragPreview, installReorderDragPreview } from "./reorder-drag-preview";
import { useFocusWithin } from "./use-focus-within";

export interface MediaItemGridCardDragReorder {
  onDragStart: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}

interface MediaItemGridCardProps {
  title: string;
  imageUrl?: string | null;
  subtitle?: string;
  onClick: () => void;
  priority?: boolean;
  actions?: ReactNode;
  starRating?: number | null;
  onStarRatingChange?: (next: number) => void;
  /** When true, surface a distinct rejected (-1) badge; desktop defaults off until pick/reject UX ships. */
  starRatingShowRejected?: boolean;
  mediaType?: "image" | "video";
  /**
   * When set, the card is draggable for reorder except when the drag originates from the star
   * control or the actions menu region.
   */
  dragReorder?: MediaItemGridCardDragReorder;
}

/** Behind text and controls on a photo. The fallbacks are for pages without the app's variables. */
const SCRIM = "hsl(var(--sidebar-background, 222.2 47.4% 11.2%) / 0.75)";

const styles: Record<string, CSSProperties> = {
  card: {
    position: "relative",
    width: "100%",
    overflow: "hidden",
    borderRadius: 8,
    background: "hsl(var(--card, 217.2 32.6% 17.5%))",
    cursor: "pointer",
  },
  imageWrap: {
    position: "relative",
    width: "100%",
    height: 256,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "block",
    transition: "transform 220ms ease",
  },
  placeholder: {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "hsl(var(--muted-foreground, 215 20.2% 65.1%))",
    fontSize: 14,
    background: "hsl(var(--accent, 217.2 32.6% 17.5%))",
  },
  actions: {
    position: "absolute",
    top: 8,
    right: 8,
    zIndex: 20,
  },
  overlay: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "flex-end",
    padding: 12,
    // Dark only behind the text, so the photo stays visible while the pointer is on it.
    background: `linear-gradient(to top, ${SCRIM} 0, ${SCRIM} 48px, transparent 128px)`,
    transition: "opacity 180ms ease",
  },
  caption: {
    color: "hsl(var(--foreground, 210 40% 98%))",
    display: "grid",
    gap: 2,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  title: {
    fontWeight: 600,
    fontSize: 14,
  },
  subtitle: {
    fontSize: 12,
  },
  mediaBadge: {
    position: "absolute",
    left: 8,
    bottom: 8,
    zIndex: 12,
    width: 24,
    height: 24,
    borderRadius: 999,
    background: SCRIM,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "hsl(var(--foreground, 210 40% 98%))",
  },
};

function isTargetInside(root: HTMLElement | null, target: EventTarget | null): boolean {
  if (!root || !target || !(target instanceof Node)) {
    return false;
  }
  return root.contains(target);
}

export function MediaItemGridCard({
  title,
  imageUrl,
  subtitle,
  onClick,
  priority = false,
  actions,
  starRating,
  onStarRatingChange,
  starRatingShowRejected = false,
  mediaType = "image",
  dragReorder,
}: MediaItemGridCardProps): ReactElement {
  const cardRef = useRef<HTMLDivElement>(null);
  const reorderDragGhostRef = useRef<HTMLDivElement | null>(null);
  const starsChromeRef = useRef<HTMLDivElement>(null);
  const actionsChromeRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [ratingFocused, setRatingFocused] = useState(false);
  const { focusWithin: actionsFocused, focusProps: actionsFocusProps } = useFocusWithin();
  const showActions = isHovered || actionsFocused;
  const [videoVisible, setVideoVisible] = useState(priority);
  const ratingExpanded = Boolean(onStarRatingChange) && (isHovered || ratingFocused);

  useEffect(() => {
    if (mediaType !== "video" || priority) {
      setVideoVisible(true);
      return;
    }
    const root = cardRef.current;
    if (!root) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVideoVisible(true);
          observer.disconnect();
        }
      },
      { root: null, rootMargin: "240px 0px" },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [mediaType, priority]);

  useEffect(() => {
    return () => {
      cleanupReorderDragPreview(reorderDragGhostRef);
    };
  }, []);

  const collapseRatingChrome = (): void => {
    setRatingFocused(false);
    const root = cardRef.current;
    const ae = document.activeElement;
    if (root && ae instanceof HTMLElement && root.contains(ae)) {
      ae.blur();
    }
  };

  return (
    <div
      ref={cardRef}
      className="@container"
      draggable={Boolean(dragReorder)}
      style={{
        ...styles.card,
        ...(dragReorder ? { cursor: "grab" } : {}),
      }}
      onClick={onClick}
      onDragStart={(event) => {
        if (!dragReorder) {
          return;
        }
        if (
          isTargetInside(starsChromeRef.current, event.target) ||
          isTargetInside(actionsChromeRef.current, event.target)
        ) {
          event.preventDefault();
          return;
        }
        const card = cardRef.current;
        if (card) {
          installReorderDragPreview(event, card, reorderDragGhostRef, {
            imageUrl,
            mediaType: mediaType ?? "image",
          });
        }
        dragReorder.onDragStart(event);
      }}
      onDragEnd={() => {
        cleanupReorderDragPreview(reorderDragGhostRef);
        dragReorder?.onDragEnd();
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        collapseRatingChrome();
      }}
    >
      <div style={styles.imageWrap}>
        {imageUrl ? (
          mediaType === "video" ? (
            videoVisible ? (
              <video
                src={imageUrl}
                muted
                preload="metadata"
                playsInline
                draggable={dragReorder ? false : undefined}
                onClick={onClick}
                style={{
                  ...styles.image,
                  ...(dragReorder ? { WebkitUserDrag: "none" as const } : {}),
                  ...(isHovered ? { transform: "scale(1.1)" } : {}),
                }}
              />
            ) : (
              <div
                style={{
                  ...styles.image,
                  background: "hsl(var(--accent, 217.2 32.6% 17.5%))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "hsl(var(--muted-foreground, 214.3 31.8% 91.4%))",
                  fontSize: 14,
                }}
                onClick={onClick}
              >
                Video
              </div>
            )
          ) : (
            <img
              src={imageUrl}
              alt={title}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              draggable={dragReorder ? false : undefined}
              onClick={onClick}
              style={{
                ...styles.image,
                ...(dragReorder ? { WebkitUserDrag: "none" as const } : {}),
                ...(isHovered ? { transform: "scale(1.1)" } : {}),
              }}
            />
          )
        ) : (
          <div style={styles.placeholder}>Preview unavailable</div>
        )}
        {mediaType === "video" ? (
          <div style={styles.mediaBadge} aria-label="Video item" title="Video">
            <svg width="13" height="13" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M2 1.5L8 5L2 8.5V1.5Z" fill="currentColor" />
            </svg>
          </div>
        ) : null}
        {starRating !== undefined || onStarRatingChange ? (
          <div
            ref={starsChromeRef}
            style={{
              position: "absolute",
              top: 8,
              left: 8,
              zIndex: 15,
              maxWidth: "calc(100% - 16px)",
            }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onFocusCapture={() => setRatingFocused(true)}
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setRatingFocused(false);
              }
            }}
          >
            <MediaItemStarRating
              starRating={starRating ?? null}
              onChange={onStarRatingChange}
              showRejectedIndicator={starRatingShowRejected}
              expanded={ratingExpanded}
              tone="onPhoto"
            />
          </div>
        ) : null}
      </div>
      {actions ? (
        <div
          ref={actionsChromeRef}
          {...actionsFocusProps}
          // A narrow card has no room for the five stars and the menu button side by side.
          className="@max-[13.25rem]:!top-10"
          style={{
            ...styles.actions,
            opacity: showActions ? 1 : 0,
            transition: "opacity 180ms ease",
            pointerEvents: showActions ? "auto" : "none",
          }}
        >
          {actions}
        </div>
      ) : null}
      <div
        style={{
          ...styles.overlay,
          opacity: isHovered ? 1 : 0,
        }}
      >
        <div style={styles.caption}>
          <div style={styles.title}>{title}</div>
          {subtitle ? <div style={styles.subtitle}>{subtitle}</div> : null}
        </div>
      </div>
    </div>
  );
}
