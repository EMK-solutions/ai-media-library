import type { ReactElement } from "react";
import { FOLDER_STATUS_JOBS } from "../../../shared/folder-status";
import { setFolderStatusJob } from "../../actions/folder-dashboard-actions";
import { UI_TEXT } from "../../lib/ui-text";
import { useDesktopStore, useDesktopStoreApi } from "../../stores/desktop-store";

/** Settings choice of the AI jobs that count toward the folder status. */
export function FolderStatusJobsSetting({ className }: { className: string }): ReactElement {
  const store = useDesktopStoreApi();
  const jobs = useDesktopStore((state) => state.folderScanningSettings.folderStatusJobs);
  return (
    // The box is around the fieldset, because a browser draws the legend on the border of its fieldset.
    <div className={className}>
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="p-0 text-sm font-medium text-foreground">{UI_TEXT.folderStatusJobsTitle}</legend>
        <p className="mb-0 mt-1 text-sm text-muted-foreground">{UI_TEXT.folderStatusJobsDescription}</p>
        <div className="mt-3 grid max-w-lg gap-2 sm:grid-cols-2">
          {FOLDER_STATUS_JOBS.map((job) => (
            <label key={job} className="inline-flex cursor-pointer items-center gap-2 justify-self-start text-sm">
              <input
                type="checkbox"
                className="size-4 shrink-0 cursor-pointer"
                checked={jobs.includes(job)}
                onChange={(event) => setFolderStatusJob(store, job, event.target.checked)}
              />
              {UI_TEXT.folderStatusJobNames[job]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
