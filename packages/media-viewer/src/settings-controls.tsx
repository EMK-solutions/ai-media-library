"use client";

import { useEffect, useId, useState, type ReactElement, type ReactNode } from "react";
import { selectedToggleClass, smallGhostIconButtonClass } from "./ui-classes";

function joinClasses(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

interface SettingsSectionCardProps {
  title: string;
  children?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  advanced?: boolean;
}

const SETTINGS_SECTION_CARD_CLASS =
  "group rounded-lg border border-border bg-card [&_summary::-webkit-details-marker]:hidden";
const SETTINGS_SECTION_HEADER_CLASS =
  "flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent group-open:rounded-b-none group-open:border-b group-open:border-border";
const SETTINGS_SECTION_BODY_CLASS = "p-4";

export type SettingsOptionSurfaceVariant = "default" | "soft-selected" | "accent-stripe" | "muted";

/** The checkbox or field shows the state, so the box around an option stays neutral. */
function settingsOptionSurfaceClass(variant: SettingsOptionSurfaceVariant): string {
  if (variant === "soft-selected") {
    return "rounded-md border border-primary bg-tint p-3";
  }
  if (variant === "muted") {
    return "rounded-md border border-border bg-muted p-3";
  }
  return "rounded-md border border-border bg-background p-3";
}

/** Question mark that shows or hides the description of an option. */
export function SettingsHelpToggle({
  title,
  expanded,
  onToggle,
}: {
  title: string;
  expanded: boolean;
  onToggle: () => void;
}): ReactElement {
  const label = `Toggle description for ${title}`;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-expanded={expanded}
      className={joinClasses(smallGhostIconButtonClass, expanded && selectedToggleClass)}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <path d="M12 17h.01" />
      </svg>
    </button>
  );
}

export function AdvancedSettingsStar(): ReactElement {
  return (
    <svg
      aria-label="Advanced setting"
      role="img"
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M8 1.7L9.75 5.5L13.9 6L10.82 8.83L11.64 12.95L8 10.9L4.36 12.95L5.18 8.83L2.1 6L6.25 5.5L8 1.7Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SettingsSectionCard({
  title,
  children,
  defaultOpen = false,
  className,
  advanced = false,
}: SettingsSectionCardProps): ReactElement {
  return (
    <details
      className={joinClasses(SETTINGS_SECTION_CARD_CLASS, className)}
      open={defaultOpen}
    >
      <summary className={SETTINGS_SECTION_HEADER_CLASS}>
        <span
          aria-hidden="true"
          className="inline-flex size-5 items-center justify-center text-muted-foreground transition-transform group-open:rotate-90"
        >
          <svg
            viewBox="0 0 16 16"
            className="h-4 w-4"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>{title}</span>
        {advanced ? <AdvancedSettingsStar /> : null}
      </summary>
      <div className={SETTINGS_SECTION_BODY_CLASS}>{children}</div>
    </details>
  );
}

interface SettingsNumberFieldProps {
  title: string;
  description: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (nextValue: number) => void;
  disabled?: boolean;
  advanced?: boolean;
  surfaceVariant?: SettingsOptionSurfaceVariant;
}

export function SettingsNumberField({
  title,
  description,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  disabled = false,
  advanced = false,
  surfaceVariant = "accent-stripe",
}: SettingsNumberFieldProps): ReactElement {
  const titleId = useId();
  const [inputValue, setInputValue] = useState(() => String(value));
  const [showDescription, setShowDescription] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInputValue(String(value));
  }, [value]);

  const commit = (): void => {
    if (disabled) {
      setInputValue(String(value));
      return;
    }
    const parsed = Number(inputValue);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
      setError(`Value must be between ${min} and ${max}.`);
      return;
    }
    setError(null);
    onChange(parsed);
  };

  return (
    <div
      className={joinClasses(
        settingsOptionSurfaceClass(surfaceVariant),
        disabled && "opacity-50",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4 id={titleId} className="m-0 text-sm font-medium text-foreground">{title}</h4>
            {advanced ? <AdvancedSettingsStar /> : null}
            <SettingsHelpToggle
              title={title}
              expanded={showDescription}
              onToggle={() => setShowDescription((current) => !current)}
            />
          </div>
          {showDescription ? (
            <div className="mt-1 whitespace-pre-line text-sm leading-6 text-muted-foreground">
              {description.trim()}
            </div>
          ) : null}
        </div>
        <input
          type="number"
          aria-labelledby={titleId}
          value={inputValue}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          className="h-9 w-32 rounded-md border border-input bg-background px-2 text-sm disabled:cursor-not-allowed"
          onChange={(event) => setInputValue(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            }
          }}
        />
      </div>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      <p className="mt-1 text-xs text-muted-foreground">
        Allowed range: {min} - {max}
      </p>
    </div>
  );
}

interface SettingsCheckboxFieldProps {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  checkboxClassName: string;
  /** When set, the control is non-interactive (e.g. informational fixed policy). */
  disabled?: boolean;
  advanced?: boolean;
  surfaceVariant?: SettingsOptionSurfaceVariant;
}

export function SettingsCheckboxField({
  title,
  description,
  checked,
  onChange,
  checkboxClassName,
  disabled = false,
  advanced = false,
  surfaceVariant = "accent-stripe",
}: SettingsCheckboxFieldProps): ReactElement {
  const [showDescription, setShowDescription] = useState(false);
  const fieldId = useId();

  return (
    <div className={settingsOptionSurfaceClass(surfaceVariant)}>
      <div className="flex items-start gap-3">
        <input
          id={fieldId}
          type="checkbox"
          className={checkboxClassName}
          checked={checked}
          disabled={disabled}
          onChange={(event) => {
            if (!disabled) {
              onChange(event.target.checked);
            }
          }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <label
              htmlFor={fieldId}
              className={`m-0 text-sm font-medium text-foreground ${disabled ? "cursor-default opacity-80" : "cursor-pointer"}`}
            >
              {title}
            </label>
            {advanced ? <AdvancedSettingsStar /> : null}
            <SettingsHelpToggle
              title={title}
              expanded={showDescription}
              onToggle={() => setShowDescription((current) => !current)}
            />
          </div>
          {showDescription ? (
            <div className="mt-1 whitespace-pre-line text-sm leading-6 text-muted-foreground">
              {description.trim()}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
