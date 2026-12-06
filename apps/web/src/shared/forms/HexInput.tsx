import { normalizeHex } from "@ezkl-erc-zkml/adapters";
import { useId } from "react";
import { FieldFrame } from "./FieldFrame";
import { describedBy, inputClassName } from "./fieldUtils";

type HexInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  /** Fixed size (e.g. 32 for bytes32); omit for variable-length bytes. */
  expectedBytes?: number;
  error?: string;
  /** Shown when the field is empty, e.g. how to fill it. */
  placeholder?: string;
};

// A CONTROLLED input: React state owns the value. The input shows `value`, and
// every keystroke goes through onChange -> state -> re-render -> new `value`.
export function HexInput({
  label,
  value,
  onChange,
  onBlur,
  expectedBytes,
  error,
  placeholder,
}: HexInputProps) {
  // useId: a unique, stable id per component instance, so many HexInputs on a
  // page never clash (ids must be unique for htmlFor / aria-describedby).
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  // Byte counter: computed from the value during render (derived, not stored).
  const digits = normalizeHex(value).length - 2;
  const bytes = Math.floor(digits / 2);
  const hint = expectedBytes
    ? `${bytes} / ${expectedBytes} bytes`
    : `${bytes} bytes`;

  return (
    <FieldFrame
      inputId={id}
      label={label}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
    >
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy({
          hintId,
          errorId,
          hasHint: true,
          hasError: Boolean(error),
        })}
        // Hex is not prose: no spellcheck squiggles, autofill or auto-capitals.
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        className={`${inputClassName} font-mono`}
      />
    </FieldFrame>
  );
}
