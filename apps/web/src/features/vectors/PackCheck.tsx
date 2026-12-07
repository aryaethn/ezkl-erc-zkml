import {
  checkVectorPack,
  MAX_PACK_BYTES,
  SPEC_PINS,
  vectorPackSchema,
  type PackCheck as PackCheckResult,
  type StandardId,
} from "@ezkl-erc-zkml/adapters";
import { Info } from "lucide-react";
import { useState } from "react";
import { Card } from "../../shared/ui/Card";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { DropZone } from "../intake/DropZone";
import { DiffValue } from "./DiffValue";

const STANDARDS = Object.keys(SPEC_PINS) as StandardId[];
const ercName = (standard: StandardId) =>
  SPEC_PINS[standard].title.split(":")[0]!;

type CheckState =
  | { status: "idle" }
  | { status: "error"; fileName: string; message: string; details: string[] }
  | { status: "done"; fileName: string; check: PackCheckResult };

// Decisions A1-A5: drop a pack, re-run the adapters on every case with the
// pack's recorded verification, and show exactly what differs.
export function PackCheck() {
  const [state, setState] = useState<CheckState>({ status: "idle" });

  async function checkFile(file: File | undefined) {
    if (!file) return;
    const fail = (message: string, details: string[] = []) =>
      setState({ status: "error", fileName: file.name, message, details });

    // Refuse huge files BEFORE reading them into memory (A4).
    if (file.size > MAX_PACK_BYTES)
      return fail(
        `The file is ${Math.round(file.size / 1024 / 1024)} MB; packs are at most 20 MB.`,
      );

    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      return fail("This file is not JSON.");
    }
    const parsed = vectorPackSchema.safeParse(json);
    if (!parsed.success)
      return fail(
        "This is not a valid vector pack.",
        parsed.error.issues
          .slice(0, 5)
          .map(
            (issue) => `${issue.path.join(".") || "(file)"}: ${issue.message}`,
          ),
      );
    setState({
      status: "done",
      fileName: file.name,
      check: checkVectorPack(parsed.data),
    });
  }

  return (
    <Card
      as="section"
      aria-labelledby="check-heading"
      className="space-y-4 p-4"
    >
      <div className="space-y-1">
        <h2 id="check-heading" className="text-lg font-semibold">
          Check a pack
        </h2>
        <p className="max-w-prose text-sm text-fg-muted">
          Drop a pack (yours from earlier, or one another implementation
          produced). The kit re-runs its current adapters on every case and
          shows exactly what differs from what the pack expects.
        </p>
      </div>
      <DropZone
        prompt="Drop a vector pack (.json) here"
        buttonLabel="Choose a pack"
        multiple={false}
        accept=".json,application/json"
        onFiles={(files) => void checkFile(files[0])}
      />

      {state.status === "error" && (
        <div role="alert" className="space-y-1 text-sm">
          <p className="text-fail">
            {state.fileName}: {state.message}
          </p>
          {state.details.length > 0 && (
            <ul className="list-disc pl-5 font-mono text-xs">
              {state.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {state.status === "done" && (
        <CheckResult fileName={state.fileName} check={state.check} />
      )}
    </Card>
  );
}

function CheckResult({
  fileName,
  check,
}: {
  fileName: string;
  check: PackCheckResult;
}) {
  const total = check.cases.length;
  const differing = check.cases.filter((c) => !c.matches);
  // Pins are per pack, so the first case says it for all (A5).
  const pinNotes = STANDARDS.flatMap((standard) => {
    const pin = check.cases[0]!.standards[standard].pinChanged;
    return pin ? [{ standard, ...pin }] : [];
  });

  return (
    <div className="space-y-4">
      {/* A live region: the result is announced when it appears. */}
      <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-mono">{fileName}</span>
        <StatusBadge status={differing.length ? "fail" : "pass"}>
          {differing.length
            ? `${differing.length} of ${total} cases differ`
            : `All ${total} cases match`}
        </StatusBadge>
      </div>
      <p className="flex items-start gap-1.5 text-xs text-fg-muted">
        <Info aria-hidden size={14} className="mt-0.5 shrink-0" />
        Proofs are not re-verified: each case reuses the verification result
        recorded in the pack, so this checks the four mappings.
      </p>
      {pinNotes.length > 0 && (
        <ul className="space-y-1 text-xs text-warn">
          {pinNotes.map((note) => (
            <li key={note.standard}>
              This pack expects {ercName(note.standard)} at{" "}
              <code className="font-mono">{note.pack.slice(0, 8)}</code>; the
              kit follows{" "}
              <code className="font-mono">{note.kit.slice(0, 8)}</code>.
              Differences there may come from the spec change.
            </li>
          ))}
        </ul>
      )}

      <div className="relative overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[40rem] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line bg-surface-sunken text-fg-muted">
              <th scope="col" className="p-2">
                Case
              </th>
              {STANDARDS.map((standard) => (
                <th key={standard} scope="col" className="p-2">
                  {ercName(standard)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {check.cases.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-b-0">
                <th scope="row" className="p-2 font-semibold">
                  {c.title}
                </th>
                {STANDARDS.map((standard) => {
                  const n = c.standards[standard].diffs.length;
                  return (
                    <td key={standard} className="p-2">
                      <StatusBadge status={n ? "fail" : "pass"}>
                        {n ? `${n} differ` : "match"}
                      </StatusBadge>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {differing.length > 0 && (
        <section aria-labelledby="differences-heading" className="space-y-3">
          <h3 id="differences-heading" className="font-semibold">
            Differences
          </h3>
          {differing.map((c) => (
            <div key={c.id} className="space-y-2">
              <h4 className="text-sm font-semibold">{c.title}</h4>
              {STANDARDS.filter((s) => c.standards[s].diffs.length).map(
                (standard) => (
                  <div
                    key={standard}
                    className="space-y-2 rounded-lg border border-line bg-surface p-3"
                  >
                    <p className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
                      {ercName(standard)}
                    </p>
                    <ul className="space-y-3">
                      {c.standards[standard].diffs.map((diff) => (
                        <li key={diff.what} className="space-y-1">
                          <p className="text-sm">{diff.what}</p>
                          <DiffValue
                            expected={diff.expected}
                            actual={diff.actual}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
