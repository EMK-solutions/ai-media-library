import { useEffect, useState, type ReactElement } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useDesktopStore } from "../../stores/desktop-store";
import { GeocoderQueueRecentCard } from "./cards/GeocoderQueueRecentCard";
import { PipelineBundleCard } from "./PipelineBundleCard";

/**
 * Renders the "central queue" view of the Background operations dock — the
 * single source of truth for bundles enqueued through the new
 * {@link PipelineScheduler}. Sits alongside the legacy per-feature cards
 * during the Phase 2-6 migration window; Phase 7 cleanup eventually replaces
 * the legacy cards entirely.
 *
 * The component is intentionally thin: it reads from `pipelineQueueSlice` and
 * renders a stack of bundle cards grouped by lifecycle bucket.
 */
export function PipelineQueueCards(): ReactElement | null {
  const running = useDesktopStore((s) => s.pipelineRunning);
  const queued = useDesktopStore((s) => s.pipelineQueued);
  const recent = useDesktopStore((s) => s.pipelineRecent);
  const dismissRecentBundle = useDesktopStore((s) => s.dismissRecentBundle);
  const geocoderRecentCompletionAt = useDesktopStore((s) => s.geocoderInitRecentCompletionAt);
  const [recentExpanded, setRecentExpanded] = useState(false);

  const completedBundleCount = recent.length;
  const hasGeocoderRecent = geocoderRecentCompletionAt !== null;
  const completedTotalCount = completedBundleCount + (hasGeocoderRecent ? 1 : 0);
  const hasCompletedSection = completedTotalCount > 0;

  useEffect(() => {
    if (hasGeocoderRecent) {
      setRecentExpanded(true);
    }
  }, [hasGeocoderRecent]);

  if (running.length === 0 && queued.length === 0 && !hasCompletedSection) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1" aria-label="Pipeline queue">
      {running.length > 0 ? (
        <div className="flex flex-col gap-1">
          {running.map((bundle) => (
            <PipelineBundleCard key={bundle.bundleId} bundle={bundle} variant="running" onDismissRecent={dismissRecentBundle} />
          ))}
        </div>
      ) : null}
      {queued.length > 0 ? (
        <Section title={`Queued (${queued.length})`}>
          {queued.map((bundle) => (
            <PipelineBundleCard key={bundle.bundleId} bundle={bundle} variant="queued" onDismissRecent={dismissRecentBundle} />
          ))}
        </Section>
      ) : null}
      {hasCompletedSection ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            className="m-0 inline-flex w-fit items-center gap-1 border-0 bg-transparent p-0 text-[11px] uppercase tracking-wide text-muted-foreground/80 shadow-none"
            aria-expanded={recentExpanded}
            onClick={() => setRecentExpanded((expanded) => !expanded)}
          >
            {recentExpanded ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
            <span>{`Completed (${completedTotalCount})`}</span>
          </button>
          {recentExpanded ? (
            <div className="flex flex-col gap-1">
              {hasGeocoderRecent ? <GeocoderQueueRecentCard /> : null}
              {recent.slice(0, 3).map((bundle) => (
                <PipelineBundleCard key={bundle.bundleId} bundle={bundle} variant="recent" onDismissRecent={dismissRecentBundle} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface SectionProps {
  title: string;
  children: ReactElement[];
}

function Section({ title, children }: SectionProps): ReactElement {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-[11px] uppercase tracking-wide text-muted-foreground">{title}</h3>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}
