import { Check, Info, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";

export type Status = "pass" | "fail" | "warn" | "info";

const style: Record<Status, string> = {
  pass: "border-pass/35 bg-pass/10 text-pass",
  fail: "border-fail/35 bg-fail/10 text-fail",
  warn: "border-warn/35 bg-warn/10 text-warn",
  info: "border-line bg-surface-sunken text-fg-muted",
};

const icon: Record<Status, typeof Check> = {
  pass: Check,
  fail: X,
  warn: TriangleAlert,
  info: Info,
};

// Status as icon + word + colour: never colour alone, so it also reads for
// colour-blind people and screen readers (the icon is decoration, so it is
// hidden from them: the word already says it).
export function StatusBadge({
  status,
  children,
}: {
  status: Status;
  children: ReactNode;
}) {
  const Icon = icon[status];
  return (
    <span
      data-status={status}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${style[status]}`}
    >
      <Icon aria-hidden size={13} strokeWidth={2.5} />
      {children}
    </span>
  );
}
