import { useEffect, useId, useRef, type ReactElement } from "react";
import { Input } from "../ui/input";
import { LIBRARY_TEXT } from "./library-text";

/** The name of a library in a dialog, with what is wrong with it below. Enter submits. */
export function LibraryNameField({
  value,
  problem,
  readOnly,
  onChange,
  onSubmit,
}: {
  value: string;
  problem: string | null;
  readOnly: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}): ReactElement {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const problemId = useId();

  // Effects run after the `autoFocus` of the dialog's Cancel button, so the field wins.
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  // Not when the problem goes away: that happens while the user types.
  useEffect(() => {
    if (problem === null) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [problem]);

  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Input
        ref={inputRef}
        value={value}
        readOnly={readOnly}
        aria-label={LIBRARY_TEXT.nameLabel}
        aria-invalid={problem !== null}
        aria-describedby={problem === null ? undefined : problemId}
        placeholder={LIBRARY_TEXT.namePlaceholder}
        className="text-foreground"
        onChange={(event) => onChange(event.target.value)}
      />
      {problem === null ? null : (
        <p id={problemId} role="alert" className="mt-1 text-sm text-destructive">
          {problem}
        </p>
      )}
    </form>
  );
}
