import { useEffect, useState } from "react";

type CopyButtonProps = {
  value: string;
  /** What is being copied, for screen readers: "Copy <label>". */
  label: string;
};

export function CopyButton({ value, label }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  // Reset "Copied" after 1.5 s. The cleanup function clears the timer if the
  // button disappears first (or is clicked again), so a stale timer never
  // fires setCopied on a component that is gone.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // Clipboard blocked (permissions, insecure context): nothing to undo.
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="shrink-0 rounded border border-line px-1.5 text-xs text-fg-muted hover:text-fg"
      >
        {copied ? "Copied" : "Copy"}
      </button>
      {/* A changed button label is not announced; a live region is. */}
      <span aria-live="polite" className="sr-only">
        {copied ? `${label} copied` : ""}
      </span>
    </>
  );
}
