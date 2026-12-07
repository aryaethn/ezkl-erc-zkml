import type { AdapterResult } from "@ezkl-erc-zkml/adapters";
import type { StandardRun } from "@ezkl-erc-zkml/adapters/dry-run";
import { ExternalLink } from "lucide-react";
import { HexValue } from "../../shared/HexValue";
import { SpecText } from "../../shared/SpecText";
import { HIGHLIGHT_CLASS } from "../issues/highlights";
import { Card } from "../../shared/ui/Card";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { DryRunLine } from "./DryRunLine";

const SECTION_HEADING =
  "text-xs font-semibold tracking-wide text-fg-muted uppercase";

// Renders any standard's AdapterResult: one component for all four columns,
// which is what the shared result shape (decision F3) was for.
export function StandardColumn({
  result,
  highlighted,
  dryRun,
}: {
  result: AdapterResult;
  /** Argument and record names to outline (the selected mapping issue). */
  highlighted: ReadonlySet<string>;
  /** This standard's dry run (step F), once run for the current inputs. */
  dryRun?: StandardRun;
}) {
  const mark = (name: string) =>
    highlighted.has(name) ? HIGHLIGHT_CLASS : undefined;
  const { pin, calls, records, checks } = result;
  const failing = checks.filter((check) => check.status === "fail").length;
  const headingId = `${pin.standard}-heading`;
  // The adapter's own calls come first, in order; extras (read-backs, the
  // settlement path) after them.
  const ran = dryRun?.status === "ran" ? dryRun.calls : [];
  const callRuns = ran.filter((run) => !run.extra);
  const extras = ran.filter((run) => run.extra);
  const differing = ran.filter((run) => !run.matches).length;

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
        {dryRun && (
          <p className="flex justify-end text-xs">
            {dryRun.status === "ran" ? (
              <StatusBadge status={differing ? "fail" : "pass"}>
                {differing
                  ? `dry run: ${differing} of ${ran.length} differ`
                  : `dry run: all ${ran.length} as predicted`}
              </StatusBadge>
            ) : (
              <StatusBadge status="info">dry run: not simulated</StatusBadge>
            )}
          </p>
        )}
      </header>

      <section className="space-y-2">
        <h4 className={SECTION_HEADING}>Calls</h4>
        {calls.length === 0 && <p className="text-sm">No call.</p>}
        {dryRun?.status === "not-simulated" && (
          <p className="text-xs text-fg-muted">
            Not simulated: {dryRun.reason}.
          </p>
        )}
        {calls.map((call, index) => {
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
              {callRuns[index] && <DryRunLine run={callRuns[index]} />}
            </div>
          );
        })}
        {extras.length > 0 && (
          <div className="space-y-2 rounded-lg border border-dashed border-line p-2">
            <p className="text-xs font-semibold text-fg-muted">
              Also executed in the dry run
            </p>
            {extras.map((run) => (
              <div key={run.signature + run.contract} className="space-y-1">
                <p className="text-xs wrap-anywhere text-fg-muted">
                  {run.contract}
                </p>
                <p className="font-mono text-xs break-all">{run.signature}</p>
                <DryRunLine run={run} />
              </div>
            ))}
          </div>
        )}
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
