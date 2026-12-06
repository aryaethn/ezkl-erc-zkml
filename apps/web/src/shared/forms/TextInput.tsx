import { useId } from "react";
import { FieldFrame } from "./FieldFrame";
import { describedBy, inputClassName } from "./fieldUtils";

type TextInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
};

export function TextInput({
  label,
  value,
  onChange,
  onBlur,
  error,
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
