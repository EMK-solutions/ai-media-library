import type { ReactElement } from "react";
import { X } from "lucide-react";
import { UI_TEXT } from "../../lib/ui-text";
import { albumFilterActiveInputClasses } from "../../lib/album-filter-active-styles";
import { cn } from "../../lib/cn";
import { buttonClass } from "../ui/button-class";
import { Input } from "../ui/input";
import { InvoiceReceiptDateFilterField } from "./invoice-receipt-date-filter-field";

function fieldClass(value: string, className?: string): string {
  return cn("h-8", className, value.trim() && albumFilterActiveInputClasses);
}

export function InvoiceReceiptFiltersPanel({
  issuedByDraft,
  dateFromDraft,
  dateToDraft,
  totalFromDraft,
  totalToDraft,
  currencyDraft,
  onIssuedByChange,
  onDateFromChange,
  onDateToChange,
  onTotalFromChange,
  onTotalToChange,
  onCurrencyChange,
  onClose,
}: {
  issuedByDraft: string;
  dateFromDraft: string;
  dateToDraft: string;
  totalFromDraft: string;
  totalToDraft: string;
  currencyDraft: string;
  onIssuedByChange: (value: string) => void;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onTotalFromChange: (value: string) => void;
  onTotalToChange: (value: string) => void;
  onCurrencyChange: (value: string) => void;
  onClose: () => void;
}): ReactElement {
  return (
    <section className="relative shrink-0 border-b border-border bg-card px-4 py-3">
      <button
        type="button"
        className={buttonClass({ variant: "ghost", size: "icon", className: "absolute right-4 top-3" })}
        onClick={onClose}
        aria-label={UI_TEXT.invoicesReceiptsFiltersClose}
        title={UI_TEXT.invoicesReceiptsFiltersClose}
      >
        <X size={16} aria-hidden="true" />
      </button>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 pr-12">
        <label className="grid min-w-[10rem] max-w-full flex-1 gap-1">
          <span className="text-xs font-medium text-muted-foreground">{UI_TEXT.invoicesReceiptsIssuedBy}</span>
          <Input
            value={issuedByDraft}
            onChange={(e) => onIssuedByChange(e.target.value)}
            className={fieldClass(issuedByDraft)}
            autoComplete="off"
          />
        </label>
        <label className="grid w-fit max-w-full gap-1">
          <span className="text-xs font-medium text-muted-foreground">{UI_TEXT.invoicesReceiptsDateFrom}</span>
          <InvoiceReceiptDateFilterField
            value={dateFromDraft}
            onChange={onDateFromChange}
            className={fieldClass(dateFromDraft, "w-36 font-mono")}
          />
        </label>
        <label className="grid w-fit max-w-full gap-1">
          <span className="text-xs font-medium text-muted-foreground">{UI_TEXT.invoicesReceiptsDateTo}</span>
          <InvoiceReceiptDateFilterField
            value={dateToDraft}
            onChange={onDateToChange}
            className={fieldClass(dateToDraft, "w-36 font-mono")}
          />
        </label>
        <label className="grid w-[7rem] gap-1">
          <span className="text-xs font-medium text-muted-foreground">{UI_TEXT.invoicesReceiptsTotalFrom}</span>
          <Input
            inputMode="decimal"
            value={totalFromDraft}
            onChange={(e) => onTotalFromChange(e.target.value)}
            className={fieldClass(totalFromDraft)}
            autoComplete="off"
          />
        </label>
        <label className="grid w-[7rem] gap-1">
          <span className="text-xs font-medium text-muted-foreground">{UI_TEXT.invoicesReceiptsTotalTo}</span>
          <Input
            inputMode="decimal"
            value={totalToDraft}
            onChange={(e) => onTotalToChange(e.target.value)}
            className={fieldClass(totalToDraft)}
            autoComplete="off"
          />
        </label>
        <label className="grid w-[4.5rem] gap-1">
          <span className="text-xs font-medium text-muted-foreground">{UI_TEXT.invoicesReceiptsCurrency}</span>
          <Input
            value={currencyDraft}
            onChange={(e) => onCurrencyChange(e.target.value)}
            maxLength={3}
            spellCheck={false}
            className={fieldClass(currencyDraft, "font-mono uppercase")}
            placeholder="EUR"
            autoComplete="off"
          />
        </label>
      </div>
    </section>
  );
}
