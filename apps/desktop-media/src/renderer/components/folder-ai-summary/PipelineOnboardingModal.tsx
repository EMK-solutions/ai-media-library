import { AudioLines, CheckCircle2, ListChecks, MapPin, RotateCw, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { GUIDED_SLIDE_ICON_RAIL_CLASS } from "../guided-content/guided-slide-body";
import { GuidedSlideNavFooter, GuidedSlidePanel } from "../guided-content/guided-slide-panel";

export type PipelineOnboardingSlideId = "face" | "geo" | "rotation" | "folderScan" | "speech";

interface PipelineOnboardingBullet {
  text: string;
  icon?: LucideIcon;
}

interface PipelineOnboardingSlide {
  id: PipelineOnboardingSlideId;
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  bullets: PipelineOnboardingBullet[];
  renderContent?: () => ReactElement;
}

const SLIDES: PipelineOnboardingSlide[] = [
  {
    id: "folderScan",
    title: "Folder tree scan",
    subtitle: "Track scan freshness and detect folders that still need scanning",
    icon: ListChecks,
    bullets: [
      { text: "Shows not scanned sub-folders first so you can prioritize updates.", icon: CheckCircle2 },
      { text: "Highlights oldest scan and latest data-change timestamps.", icon: CheckCircle2 },
      { text: "Launches folder tree scan directly from the summary card.", icon: CheckCircle2 },
    ],
  },
  {
    id: "face",
    title: "Face detection",
    subtitle: "Find people in your library automatically",
    icon: Users,
    bullets: [
      { text: "Detects faces in images and prepares people suggestions.", icon: CheckCircle2 },
      { text: "Lets you review clusters faster from the Face tab.", icon: CheckCircle2 },
      { text: "Can be re-run for new files after a folder scan.", icon: CheckCircle2 },
    ],
  },
  {
    id: "geo",
    title: "Geo-location",
    subtitle: "Turn GPS metadata into searchable location details",
    icon: MapPin,
    bullets: [
      { text: "Tracks how many files already contain GPS coordinates.", icon: CheckCircle2 },
      { text: "Extracts city/region/country details from available GPS data.", icon: CheckCircle2 },
      { text: "Helps identify folders where location coverage is still low.", icon: CheckCircle2 },
    ],
  },
  {
    id: "speech",
    title: "Video speech to text",
    subtitle: "Turn spoken words into text you can search",
    icon: AudioLines,
    bullets: [
      { text: "Whisper large-v3-turbo writes down what is said in each video, on this computer.", icon: CheckCircle2 },
      { text: "Qwen3-Embedding-0.6B can add that text to search, in the language that was spoken.", icon: CheckCircle2 },
      { text: "Play asks before the first model download. After video speech is on, Play runs the videos that still need it.", icon: CheckCircle2 },
    ],
  },
  {
    id: "rotation",
    title: "Wrongly rotated images",
    subtitle: "Spot orientation issues before editing or sharing",
    icon: RotateCw,
    bullets: [
      { text: "Checks image orientation metadata and detects likely rotation mistakes.", icon: CheckCircle2 },
      { text: "Highlights files that need manual correction.", icon: CheckCircle2 },
      { text: "Keeps your gallery and exported albums visually consistent.", icon: CheckCircle2 },
    ],
  },
];

export function PipelineOnboardingModal({
  open,
  initialSlideId,
  onClose,
}: {
  open: boolean;
  initialSlideId: PipelineOnboardingSlideId;
  onClose: () => void;
}): ReactElement | null {
  const initialIndex = useMemo(() => Math.max(0, SLIDES.findIndex((slide) => slide.id === initialSlideId)), [initialSlideId]);
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    if (open) setIndex(initialIndex);
  }, [open, initialIndex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
      if (event.key === "ArrowRight") setIndex((current) => Math.min(SLIDES.length - 1, current + 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const slide = SLIDES[index] ?? SLIDES[0];

  return (
    <GuidedSlidePanel
      primaryHeading={slide.title}
      secondaryHeading={slide.subtitle ?? null}
      icon={slide.icon}
      iconSize={76}
      headerRailClass={GUIDED_SLIDE_ICON_RAIL_CLASS}
      onClose={onClose}
      closeLabel="Close guide"
      footer={
        <GuidedSlideNavFooter
          index={index}
          count={SLIDES.length}
          onPrevious={() => setIndex((current) => Math.max(0, current - 1))}
          onNext={() => setIndex((current) => Math.min(SLIDES.length - 1, current + 1))}
        />
      }
    >
      {slide.renderContent ? (
        slide.renderContent()
      ) : (
        <div className="flex w-full gap-3">
          <div className={GUIDED_SLIDE_ICON_RAIL_CLASS} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h4 className="m-0 text-lg font-semibold text-foreground">What this pipeline helps with</h4>
            <ul className="mt-4 grid list-none gap-4 p-0">
              {slide.bullets.map((bullet) => {
                const BulletIcon = bullet.icon;
                return (
                  <li key={bullet.text} className="flex items-start gap-3 text-base leading-7">
                    {BulletIcon ? <BulletIcon size={20} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" /> : null}
                    <span className={BulletIcon ? undefined : "pl-8"}>{bullet.text}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </GuidedSlidePanel>
  );
}
