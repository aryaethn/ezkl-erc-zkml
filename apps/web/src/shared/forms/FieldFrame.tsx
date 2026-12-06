import type { ReactNode } from "react";

type FieldFrameProps = {
  inputId: string;
  label: string;
  /** Always-visible helper text, e.g. a byte counter. */
  hint?: ReactNode;
  hintId: string;
  /** Shown instead of nothing when the value is invalid. */
  error?: string;
  errorId: string;
  children: ReactNode;
};

// Label + input + hint + error, wired together for assistive technology:
// - <label htmlFor> names the input (and clicking the label focuses it).
// - The input's aria-describedby points at hintId/errorId (see describedBy
//   below), so screen readers read the hint and error when it gets focus.
export function FieldFrame({
  inputId,
  label,
  hint,
  hintId,
  error,
  errorId,
  children,
}: FieldFrameProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="font-mono text-sm">
          {label}
        </label>
        {hint && (
          <span id={hintId} className="text-xs text-fg-muted">
            {hint}
          </span>
        )}
      </div>
      {children}
      {error && (
        <p id={errorId} className="text-xs text-fail">
          {error}
        </p>
      )}
    </div>
  );
}
