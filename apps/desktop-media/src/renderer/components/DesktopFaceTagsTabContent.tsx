import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactElement } from "react";
import { Loader2, ScanFace, Tag, Trash2 } from "lucide-react";
import { FaceTagPersonSuggestionRow, FaceTagsEntryCard } from "@emk/media-viewer";
import type { BeingBoundingBox } from "@emk/media-metadata-core";
import type {
  DesktopFaceInstance,
  DesktopFacePersonTagSuggestion,
  DesktopPersonTagWithFaceCount,
} from "../../shared/ipc";
import { buttonClass } from "./ui/button-class";
import { Input } from "./ui/input";
import { Notice } from "./ui/notice";
import { useDesktopStore } from "../stores/desktop-store";
import { computeFaceBackgroundCropStyle } from "./face-cluster-utils";
import { FaceTagSelect, SELECT_NONE } from "./FaceTagSelect";

/** Same crop math as People sidebar (`computeFaceBackgroundCropStyle` + DB ref image size). */
function desktopFaceTagsTabThumbnailStyle(
  sourcePath: string,
  faceInstance: DesktopFaceInstance,
  fallbackImageWidth: number | null,
  fallbackImageHeight: number | null,
): CSSProperties | null {
  const bb = faceInstance.bounding_box;
  const bx = bb.x;
  const by = bb.y;
  const bw = bb.width;
  const bh = bb.height;
  if (bx == null || by == null || bw == null || bh == null) {
    return null;
  }
  return computeFaceBackgroundCropStyle({
    sourcePath,
    bboxX: bx,
    bboxY: by,
    bboxWidth: bw,
    bboxHeight: bh,
    imageWidth: faceInstance.ref_image_width ?? fallbackImageWidth,
    imageHeight: faceInstance.ref_image_height ?? fallbackImageHeight,
  });
}

function getCategoryLabel(category?: string | null): string | null {
  if (!category) return null;
  const map: Record<string, string> = { adult: "Adult", child: "Child", baby: "Baby" };
  return map[category.toLowerCase()] ?? category;
}

function getGenderLabel(gender?: string | null): string | null {
  if (!gender) return null;
  const map: Record<string, string> = { male: "Male", female: "Female", unknown: "Unknown", other: "Other" };
  return map[gender.toLowerCase()] ?? gender;
}

function formatFaceAgeGenderLine(faceInstance: DesktopFaceInstance | undefined): string | null {
  if (!faceInstance) return null;
  const genderLabel = getGenderLabel(faceInstance.estimated_gender);
  const genderConfidence =
    typeof faceInstance.age_gender_confidence === "number"
      ? Math.round(faceInstance.age_gender_confidence * 100)
      : null;
  const ageYears =
    typeof faceInstance.estimated_age_years === "number"
      ? Math.round(faceInstance.estimated_age_years)
      : null;

  if (!genderLabel && ageYears == null) {
    return null;
  }

  const parts: string[] = [];
  if (ageYears != null) {
    parts.push(`AI age: ${ageYears}`);
  }
  if (genderLabel) {
    parts.push(genderConfidence != null ? `${genderLabel} (${genderConfidence}%)` : genderLabel);
  }
  return parts.join(", ");
}

function VideoFacePlaceholder(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" className="size-full p-4 text-muted-foreground" aria-hidden="true">
      <circle cx="12" cy="9" r="3.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.5 19.5c1.2-2.6 3.4-4 6.5-4s5.3 1.4 6.5 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

interface DesktopFaceTagsTabContentProps {
  mediaItemId: string | null;
  sourcePath: string;
  imageWidth: number | null;
  imageHeight: number | null;
  /** Canonical metadata order; use with `faceDisplayOrder` for list + overlay. */
  boundingBoxes: BeingBoundingBox[];
  /** Maps each displayed row index → canonical `boundingBoxes` index (largest face first). */
  faceDisplayOrder: number[];
  selectedIndex: number | null;
  onSelectIndex: (index: number) => void;
  onBoundingBoxesReplace: (boxes: BeingBoundingBox[]) => void;
  onRefreshMetadataBoxes: () => Promise<BeingBoundingBox[]>;
  /** Video faces have no still crop and no overlay. Cards use a placeholder and list stored faces directly. */
  usePlaceholderThumbnail?: boolean;
  onFaceCountChange?: (count: number) => void;
}

export function DesktopFaceTagsTabContent({
  mediaItemId,
  sourcePath,
  imageWidth,
  imageHeight,
  boundingBoxes,
  faceDisplayOrder,
  selectedIndex,
  onSelectIndex,
  onBoundingBoxesReplace,
  onRefreshMetadataBoxes,
  usePlaceholderThumbnail = false,
  onFaceCountChange,
}: DesktopFaceTagsTabContentProps): ReactElement {
  const faceDetectionSettings = useDesktopStore((s) => s.faceDetectionSettings);
  const [personTags, setPersonTags] = useState<DesktopPersonTagWithFaceCount[]>([]);
  const [faceInstances, setFaceInstances] = useState<DesktopFaceInstance[]>([]);
  const [pendingFaceId, setPendingFaceId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  /** Not a failure: a field to fill in, or a detection that found nothing. */
  const [hint, setHint] = useState<{ kind: "input" | "result"; text: string } | null>(null);
  const [isDetectingLocal, setIsDetectingLocal] = useState(false);
  const [createTagFaceInstance, setCreateTagFaceInstance] =
    useState<DesktopFaceInstance | null>(null);
  const [newTagLabel, setNewTagLabel] = useState("");
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [embeddingSuggestions, setEmbeddingSuggestions] = useState<
    Record<string, DesktopFacePersonTagSuggestion | null>
  >({});

  const embeddingSuggestionFaceKey = useMemo(() => {
    return faceInstances
      .filter((f) => !f.tag_id)
      .map((f) => f.id)
      .sort()
      .join("|");
  }, [faceInstances]);

  useEffect(() => {
    const ids = embeddingSuggestionFaceKey
      ? embeddingSuggestionFaceKey.split("|").filter(Boolean)
      : [];
    if (ids.length === 0) {
      setEmbeddingSuggestions({});
      return;
    }

    let cancelled = false;
    void (async () => {
      const next: Record<string, DesktopFacePersonTagSuggestion | null> = {};
      await Promise.all(
        ids.map(async (id) => {
          try {
            next[id] = await window.desktopApi.suggestPersonTagForFace({
              faceInstanceId: id,
            });
          } catch {
            next[id] = null;
          }
        }),
      );
      if (!cancelled) {
        setEmbeddingSuggestions(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [embeddingSuggestionFaceKey]);

  useEffect(() => {
    let mounted = true;
    void window.desktopApi.listPersonTagsWithFaceCounts().then((tags) => {
      if (mounted) {
        setPersonTags(tags);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const clearMessages = useCallback((): void => {
    setErrorMessage(null);
    setHint(null);
  }, []);

  const resolveMediaItemId = useCallback(async (): Promise<string | null> => {
    if (mediaItemId) return mediaItemId;
    if (!sourcePath.trim()) return null;
    const byPath = await window.desktopApi.getMediaItemsByPaths([sourcePath]);
    return byPath[sourcePath]?.id ?? null;
  }, [mediaItemId, sourcePath]);

  const loadFaceInstances = useCallback(async () => {
    const id = await resolveMediaItemId();
    if (!id) {
      setFaceInstances([]);
      return;
    }
    const instances = await window.desktopApi.listFaceInstancesForMediaItem(id);
    setFaceInstances(instances);
  }, [resolveMediaItemId]);

  useEffect(() => {
    onFaceCountChange?.(faceInstances.length);
  }, [faceInstances.length, onFaceCountChange]);

  useEffect(() => {
    // Clear stale per-image state immediately on item switch. Without this,
    // a just-opened no-face image can briefly reuse previous image face rows
    // and synthesize overlays before the async DB fetch resolves.
    setFaceInstances([]);
    setEmbeddingSuggestions({});
    setPendingFaceId(null);
    clearMessages();
    void loadFaceInstances();
  }, [clearMessages, loadFaceInstances, mediaItemId, sourcePath]);

  useEffect(() => {
    if (usePlaceholderThumbnail) return;
    if (faceInstances.length === 0 || boundingBoxes.length > 0) return;
    void onRefreshMetadataBoxes().then((boxes) => {
      if (boxes.length > 0 || faceInstances.length === 0) return;
      const synthesized: BeingBoundingBox[] = faceInstances.map((inst) => ({
        person_category: null,
        gender: null,
        person_bounding_box: undefined,
        person_face_bounding_box: {
          x: inst.bounding_box.x ?? undefined,
          y: inst.bounding_box.y ?? undefined,
          width: inst.bounding_box.width ?? undefined,
          height: inst.bounding_box.height ?? undefined,
          image_width: inst.ref_image_width ?? undefined,
          image_height: inst.ref_image_height ?? undefined,
        },
        provider_raw_bounding_box: undefined,
      }));
      onBoundingBoxesReplace(synthesized);
    });
  }, [faceInstances, boundingBoxes.length, usePlaceholderThumbnail]);

  const faceIndexMap = useMemo(() => {
    const map = new Map<number, DesktopFaceInstance>();
    faceInstances.forEach((instance) => {
      map.set(instance.face_index, instance);
    });
    return map;
  }, [faceInstances]);

  const orderedFaceRows = useMemo(() => {
    if (usePlaceholderThumbnail) {
      return faceInstances.map((faceInstance, displayIdx) => {
        const selectValue = faceInstance.tag?.id ?? SELECT_NONE;
        const hasManualTag = selectValue !== SELECT_NONE;
        const hasSuggestion = !hasManualTag && (embeddingSuggestions[faceInstance.id] ?? null) !== null;
        const priority = hasManualTag ? 0 : hasSuggestion ? 1 : 2;
        return {
          displayIdx,
          originalIndex: faceInstance.face_index,
          box: undefined as BeingBoundingBox | undefined,
          faceInstance,
          priority,
        };
      }).sort((a, b) => a.priority - b.priority || a.displayIdx - b.displayIdx);
    }
    const rows = faceDisplayOrder.map((originalIndex, displayIdx) => {
      const faceInstance = faceIndexMap.get(originalIndex);
      const selectValue = faceInstance?.tag?.id ?? SELECT_NONE;
      const hasManualTag = selectValue !== SELECT_NONE;
      const hasSuggestion =
        !hasManualTag && faceInstance ? (embeddingSuggestions[faceInstance.id] ?? null) !== null : false;
      const priority = hasManualTag ? 0 : hasSuggestion ? 1 : 2;

      return {
        displayIdx,
        originalIndex,
        box: boundingBoxes[originalIndex],
        faceInstance,
        priority,
      };
    });

    return rows.sort((a, b) => a.priority - b.priority || a.displayIdx - b.displayIdx);
  }, [faceDisplayOrder, faceIndexMap, embeddingSuggestions, boundingBoxes, faceInstances, usePlaceholderThumbnail]);

  const handleAssignTag = async (faceInstance: DesktopFaceInstance | undefined, value: string) => {
    if (!faceInstance) {
      setErrorMessage("Face metadata is missing for this bounding box. Re-run detection.");
      return;
    }

    clearMessages();
    setPendingFaceId(faceInstance.id);
    try {
      const updated =
        value === SELECT_NONE
          ? await window.desktopApi.clearPersonTagFromFace(faceInstance.id)
          : await window.desktopApi.assignPersonTagToFace(faceInstance.id, value);
      if (!updated) {
        throw new Error("Failed to update face tag.");
      }
      setFaceInstances((current) =>
        current.map((instance) => (instance.id === updated.id ? updated : instance)),
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to update face tag.");
    } finally {
      setPendingFaceId(null);
    }
  };

  const handleCreateTag = async (faceInstance: DesktopFaceInstance | undefined) => {
    if (!faceInstance) {
      setErrorMessage("Face metadata is missing for this bounding box. Re-run detection.");
      return;
    }
    clearMessages();
    setCreateTagFaceInstance(faceInstance);
    setNewTagLabel("");
  };

  const handleSubmitCreateTag = async () => {
    if (!createTagFaceInstance) {
      return;
    }
    clearMessages();
    const label = newTagLabel.trim();
    if (!label) {
      setHint({ kind: "input", text: "Please enter a person tag name." });
      return;
    }

    setPendingFaceId(createTagFaceInstance.id);
    setIsCreatingTag(true);
    try {
      const newTag = await window.desktopApi.createPersonTag(label);
      setPersonTags((current) =>
        [...current, { ...newTag, taggedFaceCount: 0, similarFaceCount: 0 }].sort((a, b) =>
          a.label.localeCompare(b.label),
        ),
      );
      const updated = await window.desktopApi.assignPersonTagToFace(createTagFaceInstance.id, newTag.id);
      if (!updated) {
        throw new Error("Failed to assign new tag.");
      }
      setFaceInstances((current) =>
        current.map((instance) => (instance.id === updated.id ? updated : instance)),
      );
      setCreateTagFaceInstance(null);
      setNewTagLabel("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to create person tag.");
    } finally {
      setIsCreatingTag(false);
      setPendingFaceId(null);
    }
  };

  const handleDeleteFace = async (faceInstance: DesktopFaceInstance | undefined) => {
    if (!faceInstance) {
      setErrorMessage("Face metadata is missing for this bounding box. Re-run detection.");
      return;
    }
    clearMessages();
    setPendingFaceId(faceInstance.id);
    try {
      const deleted = await window.desktopApi.deleteFaceInstance(faceInstance.id);
      if (!deleted) {
        throw new Error("Failed to delete face instance.");
      }

      setFaceInstances((current) =>
        current
          .filter((instance) => instance.id !== faceInstance.id)
          .map((instance) =>
            instance.face_index > faceInstance.face_index
              ? { ...instance, face_index: instance.face_index - 1 }
              : instance,
          ),
      );
      if (!usePlaceholderThumbnail) {
        onBoundingBoxesReplace(boundingBoxes.filter((_box, i) => i !== faceInstance.face_index));
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to delete face instance.");
    } finally {
      setPendingFaceId(null);
    }
  };

  const handleDetectFacesLocal = async () => {
    clearMessages();
    setIsDetectingLocal(true);
    try {
      const result = await window.desktopApi.detectFacesForMediaItem(sourcePath, faceDetectionSettings);
      if (result.stopped) {
        setHint({ kind: "result", text: "Face detection was stopped." });
        return;
      }
      await loadFaceInstances();
      const nextBoxes = await onRefreshMetadataBoxes();
      onBoundingBoxesReplace(nextBoxes);
      if (result.faceCount === 0) {
        setHint({ kind: "result", text: "No faces detected for this photo." });
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to detect faces.");
    } finally {
      setIsDetectingLocal(false);
    }
  };

  return (
    <div className="space-y-4">
      {errorMessage ? (
        <Notice tone="failed">{errorMessage}</Notice>
      ) : null}
      {hint?.kind === "input" ? <Notice tone="attention">{hint.text}</Notice> : null}
      {hint?.kind === "result" ? (
        <p role="status" className="text-sm text-muted-foreground">
          {hint.text}
        </p>
      ) : null}

      {createTagFaceInstance ? (
        <div className="space-y-2 rounded-lg border border-border bg-background p-3">
          <p className="text-sm text-muted-foreground">
            Create a new person tag and assign it to the selected face.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              value={newTagLabel}
              onChange={(event) => setNewTagLabel(event.target.value)}
              placeholder="Enter person name..."
              className="h-8 min-w-40 flex-1"
              autoFocus
            />
            <button
              type="button"
              className={buttonClass({ variant: "primary" })}
              onClick={() => void handleSubmitCreateTag()}
              disabled={isCreatingTag}
            >
              {isCreatingTag ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create and assign"
              )}
            </button>
            <button
              type="button"
              className={buttonClass()}
              onClick={() => {
                setCreateTagFaceInstance(null);
                setNewTagLabel("");
              }}
              disabled={isCreatingTag}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {orderedFaceRows.length > 0 ? (
        <>
          {usePlaceholderThumbnail ? null : (
            <p className="text-sm text-muted-foreground">
              Click a face entry to highlight the corresponding bounding box on the photo.
            </p>
          )}

          {orderedFaceRows.map(({ box, displayIdx, originalIndex, faceInstance }) => {
            const isPending = Boolean(faceInstance && pendingFaceId === faceInstance.id);
            const selectValue = faceInstance?.tag?.id ?? SELECT_NONE;
            const embeddingSuggestion =
              faceInstance && selectValue === SELECT_NONE
                ? embeddingSuggestions[faceInstance.id] ?? null
                : null;
            const ageGenderLine =
              faceDetectionSettings.showAiAgeGenderInFaceTagsPanel
                ? formatFaceAgeGenderLine(faceInstance)
                : null;

            return (
              <FaceTagsEntryCard
                key={`${mediaItemId ?? sourcePath}-orig-${originalIndex}`}
                index={displayIdx}
                isSelected={selectedIndex === displayIdx}
                onSelect={onSelectIndex}
                thumbnail={usePlaceholderThumbnail ? <VideoFacePlaceholder /> : undefined}
                thumbnailStyle={
                  !usePlaceholderThumbnail && faceInstance
                    ? desktopFaceTagsTabThumbnailStyle(
                        sourcePath,
                        faceInstance,
                        imageWidth,
                        imageHeight,
                      )
                    : null
                }
                controls={
                  <div
                    className="flex items-center gap-2"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <FaceTagSelect
                      value={selectValue}
                      disabled={isPending}
                      personTags={personTags}
                      onCreateTag={() => void handleCreateTag(faceInstance)}
                      onAssignTag={(value) => void handleAssignTag(faceInstance, value)}
                    />
                    <button
                      type="button"
                      className={buttonClass({ size: "icon", className: "text-destructive" })}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleDeleteFace(faceInstance);
                      }}
                      disabled={isPending}
                      title="Remove person tag from face"
                      aria-label="Remove person tag from face"
                    >
                      {isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                    </button>
                  </div>
                }
                suggestionRow={
                  embeddingSuggestion && faceInstance ? (
                    <FaceTagPersonSuggestionRow
                      tagLabel={embeddingSuggestion.tagLabel}
                      similarityScore={embeddingSuggestion.score}
                      disabled={isPending}
                      onAssign={() => void handleAssignTag(faceInstance, embeddingSuggestion.tagId)}
                    />
                  ) : null
                }
                details={
                  <div className="space-y-1 text-xs text-muted-foreground">
                    {box && getCategoryLabel(box.person_category) ? (
                      <div>{getCategoryLabel(box.person_category)}</div>
                    ) : null}
                    {box?.gender ? <div>{getGenderLabel(box.gender)}</div> : null}
                    {ageGenderLine ? <div>{ageGenderLine}</div> : null}
                  </div>
                }
              />
            );
          })}
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          <Tag size={32} className="mx-auto mb-2 text-muted-foreground" />
          <p>No faces detected for this media item yet.</p>
          <p className="mt-1 text-xs">
            Run face detection to create face entries and assign tags.
          </p>
        </div>
      )}

      {usePlaceholderThumbnail ? null : (
      <div>
        <button
          type="button"
          onClick={() => void handleDetectFacesLocal()}
          disabled={isDetectingLocal}
          className={buttonClass()}
        >
          {isDetectingLocal ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Detecting faces - local...
            </>
          ) : (
            <>
              <ScanFace className="size-4" />
              Detect faces - local
            </>
          )}
        </button>
      </div>
      )}
    </div>
  );
}
