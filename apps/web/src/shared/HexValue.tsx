import { CopyButton } from "./CopyButton";

type HexValueProps = {
  value: string;
  /** What the value is, for the copy button ("calldata"). */
  label: string;
};

const MAX_INLINE = 24;

/** "0x80b1…c333" for long values; short values stay whole. */
function shorten(value: string): string {
  return value.length <= MAX_INLINE
    ? value
    : `${value.slice(0, 10)}…${value.slice(-6)}`;
}

// Long values (calldata is up to 4 KB) are shortened in the middle, with the
// byte count, a copy button, and a native <details> to expand the full value.
export function HexValue({ value, label }: HexValueProps) {
  const isHex = /^0x[0-9a-fA-F]*$/.test(value);
  const size = isHex ? `${(value.length - 2) / 2} B` : `${value.length} chars`;

  if (value.length <= MAX_INLINE) {
    return <code className="font-mono text-xs break-all">{value}</code>;
  }
  return (
    <div className="flex min-w-0 items-start gap-1.5">
      <details className="min-w-0 flex-1">
        <summary className="min-h-6 cursor-pointer py-1 font-mono text-xs">
          {shorten(value)} <span className="text-fg-muted">({size})</span>
        </summary>
        <pre className="mt-1 max-h-48 overflow-y-auto rounded bg-surface-sunken p-2 font-mono text-xs break-all whitespace-pre-wrap">
          {value}
        </pre>
      </details>
      <CopyButton value={value} label={label} />
    </div>
  );
}
