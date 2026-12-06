import { useId } from "react";
import { FieldFrame } from "./FieldFrame";
import { describedBy, inputClassName } from "./fieldUtils";

type TextInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
  /** Shown when the field is empty, e.g. how to fill it. */
  placeholder?: string;
  /** "numeric" shows a number keypad on phones. */
  inputMode?: "text" | "numeric";
};

export function TextInput({
  label,
  value,
  onChange,
  onBlur,
  error,
  placeholder,
  inputMode,
}: TextInputProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <FieldFrame
      inputId={id}
      label={label}
      hintId={`${id}-hint`}
      error={error}
      errorId={errorId}
    >
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        inputMode={inputMode}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy({
          errorId,
          hasHint: false,
          hasError: Boolean(error),
        })}
        className={inputClassName}
      />
    </FieldFrame>
  );
}
