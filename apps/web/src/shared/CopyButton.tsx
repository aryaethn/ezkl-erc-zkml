import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./ui/Button";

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
      <Button
        variant="quiet"
        size="sm"
        onClick={copy}
        aria-label={`Copy ${label}`}
      >
        {copied ? (
          <Check aria-hidden size={12} />
        ) : (
          <Copy aria-hidden size={12} />
        )}
        {copied ? "Copied" : "Copy"}
      </Button>
      {/* A changed button label is not announced; a live region is. */}
      <span aria-live="polite" className="sr-only">
        {copied ? `${label} copied` : ""}
      </span>
    </>
  );
}
