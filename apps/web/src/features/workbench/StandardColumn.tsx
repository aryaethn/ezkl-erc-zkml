import type { AdapterResult, CheckStatus } from "@ezkl-erc-zkml/adapters";
import { HexValue } from "../../shared/HexValue";
import { SpecText } from "../../shared/SpecText";
import { HIGHLIGHT_CLASS } from "../issues/highlights";

const STATUS_CLASS: Record<CheckStatus, string> = {
  pass: "text-pass",
  fail: "text-fail",
  warn: "text-warn",
  info: "text-fg-muted",
};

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
    <article
      aria-labelledby={headingId}
      className="min-w-0 space-y-4 rounded-xl border border-line bg-surface-raised p-3"
    >
      <header className="space-y-1">
        <h3 id={headingId} className="font-semibold">
          {pin.title}
        </h3>
        <p className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <a
            href={pin.url}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-fg-muted underline"
          >
            pinned @ {pin.commit.slice(0, 8)}
          </a>
          {/* Status as a word, not only a colour. */}
          <span
            className={
              failing ? "font-semibold text-fail" : "font-semibold text-pass"
            }
          >
            {failing ? `${failing} failing` : "all checks pass"}
          </span>
        </p>
      </header>

      <section className="space-y-3">
        <h4 className="text-sm font-semibold text-fg-muted">Calls</h4>
        {calls.length === 0 && <p className="text-sm">No call.</p>}
        {calls.map((call) => (
          <div
            key={call.signature}
            className="space-y-1 border-l-2 border-line pl-2"
          >
            <p className="text-xs wrap-anywhere text-fg-muted">
              {call.contract}
            </p>
            <p className="font-mono text-xs break-all">{call.signature}</p>
            <dl className="space-y-1 text-xs">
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
              <div>
                <dt className="text-fg-muted">calldata</dt>
                <dd>
                  <HexValue
                    value={call.calldata}
                    label={`${call.signature} calldata`}
                  />
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-semibold text-fg-muted">Records</h4>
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
        <h4 className="text-sm font-semibold text-fg-muted">Checks</h4>
        <ul className="space-y-2 text-xs">
          {checks.map((check) => (
            <li key={check.id}>
              <span
                className={`font-mono font-semibold uppercase ${STATUS_CLASS[check.status]}`}
              >
                {check.status}
              </span>{" "}
              {check.message}
              {check.specQuote && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-fg-muted">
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
    </article>
  );
}
