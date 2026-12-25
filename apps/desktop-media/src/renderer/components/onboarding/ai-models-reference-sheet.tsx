import { X } from "lucide-react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../../hooks/use-dialog-focus";
import { buttonClass } from "../ui/button-class";
import { dataTableCellClass, dataTableClass, dataTableHeadCellClass, dataTableRowClass } from "../ui/data-table";
import { PageHeader } from "../ui/page-header";
import { AI_MODEL_REFERENCE_ROWS } from "./ai-models-reference-data";

export function AiModelsReferenceSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): ReactElement | null {
  const dialogRef = useDialogFocus(open, (event) => {
    if (event.key === "Escape") onClose();
  });
  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[1110] flex items-center justify-center bg-overlay p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="AI models and licenses"
        tabIndex={-1}
        className="flex max-h-[85vh] w-full max-w-[57.5rem] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl outline-none"
      >
        <PageHeader
          level={2}
          title="AI models and licenses"
          className="shrink-0 border-b border-border px-5 py-3"
          actions={
            <button
              type="button"
              className={buttonClass({ variant: "ghost", size: "icon" })}
              title="Close"
              aria-label="Close"
              onClick={onClose}
            >
              <X size={16} aria-hidden="true" />
            </button>
          }
        />
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          <p className="mb-3 text-sm text-muted-foreground">
            Short reference only—verify each vendor page before production use. Installed model ids are chosen in
            Settings.
          </p>
          <table className={dataTableClass}>
            <thead>
              <tr>
                <th className={dataTableHeadCellClass}>Purpose</th>
                <th className={dataTableHeadCellClass}>Model / family</th>
                <th className={dataTableHeadCellClass}>License</th>
              </tr>
            </thead>
            <tbody>
              {AI_MODEL_REFERENCE_ROWS.map((row) => (
                <tr key={row.purpose} className={dataTableRowClass()}>
                  <td className={dataTableCellClass}>{row.purpose}</td>
                  <td className={`${dataTableCellClass} text-muted-foreground`}>{row.nameOrFamily}</td>
                  <td className={dataTableCellClass}>
                    <a
                      href={row.licenseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-primary underline-offset-2 hover:underline"
                    >
                      {row.licenseUrl}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>,
    document.body,
  );
}
