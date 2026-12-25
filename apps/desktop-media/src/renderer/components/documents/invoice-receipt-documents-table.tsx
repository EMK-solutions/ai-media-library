import type { ReactElement } from "react";
import { AlertTriangle, Eye, EyeOff } from "lucide-react";
import type { InvoiceReceiptDocumentRow } from "../../../shared/ipc";
import {
  formatInvoiceTotalDisplayParts,
  formatInvoiceVatDisplayParts,
} from "../../lib/invoice-receipt-amount-warnings";
import { isInvoiceReceiptSampleRowId } from "../../lib/invoice-receipt-mock-rows";
import { UI_TEXT } from "../../lib/ui-text";
import { cn } from "../../lib/cn";
import { toFileUrl } from "../face-cluster-utils";
import { buttonClass } from "../ui/button-class";
import {
  dataTableCellClass,
  dataTableClass,
  dataTableFrameClass,
  dataTableHeadCellClass,
  dataTableNumberClass,
  dataTableRowClass,
} from "../ui/data-table";

const TABLE_COL_COUNT = 5;
const THUMB_BOX = "size-[84px] shrink-0 rounded-md object-cover";

function AmberHint({ label }: { label: string }): ReactElement {
  return (
    <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-warning">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function renderThumbCell(row: InvoiceReceiptDocumentRow, show: boolean): ReactElement {
  if (!show) {
    return <span className="inline-block min-h-[1lh]" aria-hidden="true" />;
  }
  if (!row.sourcePath.trim() || isInvoiceReceiptSampleRowId(row.id)) {
    return (
      <div
        className={`flex ${THUMB_BOX} items-center justify-center border border-dashed border-border text-xs text-muted-foreground`}
      >
        Sample
      </div>
    );
  }
  const url = toFileUrl(row.sourcePath);
  if (row.mediaKind === "video") {
    return (
      <video className={THUMB_BOX} src={url} muted preload="metadata" playsInline />
    );
  }
  return <img className={THUMB_BOX} src={url} alt="" loading="lazy" decoding="async" />;
}

const headCellClass = cn(dataTableHeadCellClass, "sticky top-0 z-10");
const headNumberCellClass = cn(headCellClass, dataTableNumberClass);
const cellClass = cn(dataTableCellClass, "align-middle");

export function InvoiceReceiptDocumentsTable({
  rows,
  showThumbnails,
  onToggleThumbnails,
  onOpenItem,
  nothingFound,
  nothingFoundLabel,
}: {
  rows: InvoiceReceiptDocumentRow[];
  showThumbnails: boolean;
  onToggleThumbnails: (next: boolean) => void;
  onOpenItem: (mediaItemId: string, catalogSourcePath?: string | null) => void;
  nothingFound: boolean;
  nothingFoundLabel: string;
}): ReactElement {
  const toggleLabel = showThumbnails
    ? UI_TEXT.invoicesReceiptsToggleThumbnailsHide
    : UI_TEXT.invoicesReceiptsToggleThumbnailsShow;

  return (
    <div className={cn(dataTableFrameClass, "min-w-[640px]")}>
      <table className={dataTableClass}>
        <thead>
          <tr>
            <th className={cn(headCellClass, showThumbnails ? "w-[108px]" : "w-12")}>
              <button
                type="button"
                className={buttonClass({ variant: "ghost", size: "iconSm" })}
                onClick={() => onToggleThumbnails(!showThumbnails)}
                title={toggleLabel}
                aria-label={toggleLabel}
              >
                {showThumbnails ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </th>
            <th className={headCellClass}>{UI_TEXT.invoicesReceiptsColumnIssuer}</th>
            <th className={headCellClass}>{UI_TEXT.invoicesReceiptsColumnDate}</th>
            <th className={headNumberCellClass}>{UI_TEXT.invoicesReceiptsColumnTotal}</th>
            <th className={headNumberCellClass}>{UI_TEXT.invoicesReceiptsColumnVat}</th>
          </tr>
        </thead>
        <tbody>
          {nothingFound ? (
            <tr>
              <td
                colSpan={TABLE_COL_COUNT}
                className="px-3 py-8 text-center text-sm text-muted-foreground"
              >
                {nothingFoundLabel}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const totalParts = formatInvoiceTotalDisplayParts(row.totalAmount, row.currency);
              const vatParts = formatInvoiceVatDisplayParts(
                row.totalAmount,
                row.vatPercent,
                row.vatAmount,
                row.currency,
              );
              return (
                <tr
                  key={row.id}
                  className={cn(
                    "last:[&>td]:border-b-0",
                    !isInvoiceReceiptSampleRowId(row.id) && `cursor-pointer ${dataTableRowClass()}`,
                  )}
                  onClick={() => {
                    if (!isInvoiceReceiptSampleRowId(row.id)) {
                      onOpenItem(row.id, row.sourcePath);
                    }
                  }}
                >
                  <td className={cellClass}>{renderThumbCell(row, showThumbnails)}</td>
                  <td className={cn(cellClass, "max-w-[14rem] truncate")} title={row.issuer ?? undefined}>{row.issuer ?? "—"}</td>
                  <td className={cn(cellClass, "tabular-nums")}>{row.invoiceDate ?? "—"}</td>
                  <td className={cn(cellClass, dataTableNumberClass)}>
                    <div className="flex flex-col items-end">
                      <span>{totalParts.display}</span>
                      {totalParts.decimalPlacesWarning ? (
                        <AmberHint label={UI_TEXT.invoicesReceiptsTotalDecimalSuspicious} />
                      ) : null}
                    </div>
                  </td>
                  <td className={cn(cellClass, dataTableNumberClass)}>
                    <div className="flex flex-col items-end">
                      <span>{vatParts.line}</span>
                      {vatParts.percentMismatch ? (
                        <AmberHint label={UI_TEXT.invoicesReceiptsVatConsistencyWrong} />
                      ) : null}
                      {vatParts.decimalWarningOnAmount ? (
                        <AmberHint label={UI_TEXT.invoicesReceiptsVatDecimalSuspicious} />
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
