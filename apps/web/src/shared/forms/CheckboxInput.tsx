import { useId } from "react";

type CheckboxInputProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

// A yes/no field. A checkbox can't be half-typed or invalid, so it needs no
// error or hint wiring, only a label tied to it with htmlFor.
export function CheckboxInput({
  label,
  checked,
  onChange,
}: CheckboxInputProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5"
      />
      <label htmlFor={id} className="font-mono text-sm">
        {label}
      </label>
    </div>
  );
}
