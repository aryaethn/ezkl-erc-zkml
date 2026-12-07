import type { AdapterResult } from "@ezkl-erc-zkml/adapters";
import { ExternalLink } from "lucide-react";
import { HexValue } from "../../shared/HexValue";
import { SpecText } from "../../shared/SpecText";
import { HIGHLIGHT_CLASS } from "../issues/highlights";
import { Card } from "../../shared/ui/Card";
import { StatusBadge } from "../../shared/ui/StatusBadge";

const SECTION_HEADING =
  "text-xs font-semibold tracking-wide text-fg-muted uppercase";

// Renders any standard's AdapterResult: one component for all four columns,
// which is what the shared result shape (decision F3) was for.
export function StandardColumn({
  result,
  highlighted,
}: {
  result: AdapterResult;
  /** Argument and record names to outline (the selected mapping issue). */
  highlighted: ReadonlySet<string>;
}) {
  const mark = (name: string) =>
    highlighted.has(name) ? HIGHLIGHT_CLASS : undefined;
  const { pin, calls, records, checks } = result;
  const failing = checks.filter((check) => check.status === "fail").length;
  const headingId = `${pin.standard}-heading`;

  return (
    <Card
      as="article"
      aria-labelledby={headingId}
      className="min-w-0 space-y-4"
    >
      <header className="space-y-2 border-b border-line pb-3">
        <h3 id={headingId} className="leading-snug font-semibold">
          {pin.title}
        </h3>
        <p className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <a
            href={pin.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-6 items-center gap-1 font-mono text-fg-muted underline underline-offset-2 hover:text-fg"
          >
            pinned @ {pin.commit.slice(0, 8)}
            <ExternalLink aria-hidden size={12} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <StatusBadge status={failing ? "fail" : "pass"}>
            {failing ? `${failing} failing` : "all checks pass"}
          </StatusBadge>
        </p>
      </header>

      <section className="space-y-2">
        <h4 className={SECTION_HEADING}>Calls</h4>
        {calls.length === 0 && <p className="text-sm">No call.</p>}
        {calls.map((call) => {
          // A selected mapping issue may outline an argument in here: then
          // the call opens, so the outline can be seen (decision B5).
          const showsHighlight = call.args.some((arg) =>
            highlighted.has(arg.name),
          );
          return (
            <div
              key={call.signature}
              className="space-y-1.5 rounded-lg border border-line bg-surface p-2"
            >
              <p className="text-xs wrap-anywhere text-fg-muted">
                {call.contract}
              </p>
              <p className="font-mono text-xs font-semibold break-all">
                {call.signature}
              </p>
              <dl className="text-xs">
                <dt className="text-fg-muted">calldata</dt>
                <dd>
                  <HexValue
                    value={call.calldata}
                    label={`${call.signature} calldata`}
                  />
                </dd>
              </dl>
              {/* Collapsed by default: the signature and calldata are what
                  you send; the arguments are one click away. */}
              <details open={showsHighlight}>
                <summary className="min-h-6 cursor-pointer py-1 text-xs text-fg-muted hover:text-fg">
                  {call.args.length} argument{call.args.length === 1 ? "" : "s"}
                </summary>
                <dl className="mt-1.5 space-y-1.5 text-xs">
                  {call.args.map((arg) => (
                    <div key={arg.name} className={mark(arg.name)}>
                      <dt className="text-fg-muted">
                        {arg.name} <span className="font-mono">{arg.type}</span>
                      </dt>
                      <dd>
                        <HexValue value={arg.value} label={arg.name} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <h4 className={SECTION_HEADING}>Records</h4>
        <dl className="space-y-2 text-xs">
          {records.map((record) => (
            <div key={record.name} className={mark(record.name)}>
              <dt>
                {record.name}{" "}
                <span className="text-fg-muted">: {record.derivation}</span>
              </dt>
              <dd>
                <HexValue value={record.value} label={record.name} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-2">
        <h4 className={SECTION_HEADING}>Checks</h4>
        <ul className="space-y-2 text-xs">
          {checks.map((check) => (
            <li key={check.id}>
              <StatusBadge status={check.status}>{check.status}</StatusBadge>{" "}
              {check.message}
              {check.specQuote && (
                <details className="mt-1">
                  <summary className="min-h-6 cursor-pointer py-1 text-fg-muted">
                    Spec text
                  </summary>
                  <blockquote className="mt-1 border-l-2 border-line pl-2 text-fg-muted">
                    <SpecText text={check.specQuote} />
                  </blockquote>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Card>
  );
}
