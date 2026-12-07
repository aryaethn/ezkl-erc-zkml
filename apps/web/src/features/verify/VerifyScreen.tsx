import { summarizeProof, toEzklProofJson } from "@ezkl-erc-zkml/adapters";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../shared/ui/Button";
import { Card } from "../../shared/ui/Card";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useWorkbench } from "../workbench/workbenchContext";
import { parseDraft } from "../workbench/workbenchDraft";
import {
  verifier,
  VerificationCancelled,
  type EvmVerifyResult,
  type VerifyResult,
} from "./verifierClient";

// Step E (E4): the same proof, checked by two independent verifiers. EZKL's
// own verifier compiled to WebAssembly, and the Solidity verifier EZKL
// generates for chains, run in an EVM in the worker. Disagreement is itself a
// finding (product spec).

const MAX_CONTRACT_SIZE = 24_576; // EIP-170

type Run<R> =
  | { status: "idle" }
  | { status: "running" }
  | { status: "done"; result: R }
  | { status: "error"; message: string }
  | { status: "unavailable" };

const n = (value: number | bigint) => value.toLocaleString("en-US");
const ms = (value: number) => `${n(Math.round(value))} ms`;

export function VerifyScreen() {
  const { draft } = useWorkbench();
  const { envelope } = parseDraft(draft);
  const { proof } = draft.evidence;
  const [wasm, setWasm] = useState<Run<VerifyResult>>({ status: "idle" });
  const [evm, setEvm] = useState<Run<EvmVerifyResult>>({ status: "idle" });
  // What the shown results are ABOUT; results for other evidence are hidden.
  const [checkedKey, setCheckedKey] = useState<string | null>(null);
  const running = useRef(false);

  const key = `${summarizeProof(proof.bytes).keccak256}:${proof.instances.join(",")}:${envelope?.model.vkHash}:${Object.values(draft.artifacts).join(",")}`;
  const current = checkedKey === key;
  const shownWasm: Run<VerifyResult> = current ? wasm : { status: "idle" };
  const shownEvm: Run<EvmVerifyResult> = current ? evm : { status: "idle" };

  // Leaving the screen mid-run stops the worker (as on Vectors).
  useEffect(
    () => () => {
      if (running.current) verifier.cancel();
    },
    [],
  );

  async function verifyBoth() {
    if (!envelope) return;
    running.current = true;
    setCheckedKey(key);
    setWasm({ status: "running" });
    setEvm(
      draft.artifacts.verifier
        ? { status: "running" }
        : { status: "unavailable" },
    );
    const fail = (error: unknown) =>
      error instanceof VerificationCancelled
        ? ({ status: "idle" } as const)
        : ({
            status: "error",
            message: error instanceof Error ? error.message : String(error),
          } as const);
    try {
      // One after the other, not interleaved: each time measures only itself.
      try {
        const result = await verifier.verify({
          proofJson: toEzklProofJson(proof),
          vkHash: envelope.model.vkHash,
          artifacts: draft.artifacts,
        });
        setWasm({ status: "done", result });
      } catch (error) {
        setWasm(fail(error));
        if (error instanceof VerificationCancelled) {
          setEvm({ status: "idle" });
          return;
        }
      }
      if (draft.artifacts.verifier) {
        try {
          const result = await verifier.evmVerify({
            proof,
            verifierUrl: draft.artifacts.verifier,
          });
          setEvm({ status: "done", result });
        } catch (error) {
          setEvm(fail(error));
        }
      }
    } finally {
      running.current = false;
    }
  }

  const isRunning =
    shownWasm.status === "running" || shownEvm.status === "running";
  const source =
    draft.source.kind === "example"
      ? "Bundled example (tiny-linear)"
      : `Your files: ${draft.source.names.join(", ")}`;

  return (
    <div className="space-y-6">
      <div className="max-w-3xl space-y-2">
        <h1 tabIndex={-1} className="text-2xl font-semibold">
          Verify
        </h1>
        <p className="text-fg-muted">
          Two independent checks of the same proof: EZKL&apos;s own verifier
          compiled to WebAssembly, and the Solidity verifier EZKL generates for
          chains, run in an EVM inside your browser. If they ever disagree, that
          is itself a finding.
        </p>
      </div>

      <Card
        as="section"
        aria-labelledby="run-heading"
        className="max-w-3xl space-y-3 p-4"
      >
        <h2 id="run-heading" className="sr-only">
          Run
        </h2>
        <p className="text-sm">
          Proof from the Workbench: <strong>{source}</strong>.
        </p>
        {envelope ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={verifyBoth} disabled={isRunning}>
              {current && !isRunning ? "Verify again" : "Verify with both"}
            </Button>
            {isRunning && (
              <Button onClick={() => verifier.cancel()}>Cancel</Button>
            )}
          </div>
        ) : (
          <p className="text-sm text-fail">
            The Workbench has invalid fields.{" "}
            <Link to="/workbench" className="underline">
              Fix them on the Workbench
            </Link>{" "}
            first.
          </p>
        )}
        <Agreement wasm={shownWasm} evm={shownEvm} />
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <ResultCard
          id="wasm"
          title="EZKL verifier (WebAssembly)"
          subtitle="EZKL 22.0.1 compiled to WASM: the result the Workbench uses."
          run={shownWasm}
          render={(r) => (
            <>
              <Verdict accepted={r.proofValid} />
              {r.reason && (
                <p className="text-xs text-fg-muted">EZKL: {r.reason}</p>
              )}
              <Facts
                rows={[
                  ["Verifying key matches vkHash", r.vkMatches ? "yes" : "no"],
                  [
                    "Time",
                    `${ms(r.timings.verifyMs)}${r.timings.initMs ? ` (+ ${ms(r.timings.initMs)} WASM start-up)` : ""}`,
                  ],
                ]}
              />
            </>
          )}
        />
        <ResultCard
          id="evm"
          title="Solidity verifier (EVM)"
          subtitle="EZKL's generated Halo2Verifier, deployed in an empty in-memory chain (Shanghai)."
          run={shownEvm}
          render={(r) => (
            <>
              <Verdict
                accepted={r.accepted}
                note={r.reverted ? "verifyProof reverted" : undefined}
              />
              <Facts
                rows={[
                  ["Gas used by verifyProof", n(r.gasUsed)],
                  [
                    "Verifier contract",
                    <span
                      key="size"
                      className="inline-flex flex-wrap items-center gap-2"
                    >
                      {n(r.codeSize)} of {n(MAX_CONTRACT_SIZE)} bytes
                      <StatusBadge
                        status={
                          r.codeSize <= MAX_CONTRACT_SIZE ? "pass" : "warn"
                        }
                      >
                        {r.codeSize <= MAX_CONTRACT_SIZE
                          ? "deployable"
                          : "too large for mainnet"}
                      </StatusBadge>
                    </span>,
                  ],
                  ["Time", ms(r.timings.verifyMs)],
                ]}
              />
            </>
          )}
          unavailable={
            <p className="text-sm text-fg-muted">
              No compiled verifier for these files.{" "}
              <Link to="/" hash="your-files" className="text-accent underline">
                Add verifier.bin on Home
              </Link>{" "}
              (or a Foundry / solc JSON build) to run this check.
            </p>
          }
        />
      </div>
    </div>
  );
}

function Agreement({
  wasm,
  evm,
}: {
  wasm: Run<VerifyResult>;
  evm: Run<EvmVerifyResult>;
}) {
  // A live region: the verdict is announced when both are in.
  let text: ReactNode = null;
  if (wasm.status === "done" && evm.status === "done") {
    const a = wasm.result.proofValid;
    const b = evm.result.accepted;
    text =
      a === b ? (
        <StatusBadge status="pass">
          {`Both verifiers agree: ${a ? "accepted" : "rejected"}`}
        </StatusBadge>
      ) : (
        <StatusBadge status="fail">
          The verifiers DISAGREE: this is a finding
        </StatusBadge>
      );
  } else if (wasm.status === "done" && evm.status === "unavailable") {
    text = "Only the WASM verifier ran: there is no compiled verifier.";
  }
  return (
    <p role="status" className="text-sm">
      {text}
    </p>
  );
}

function ResultCard<R>({
  id,
  title,
  subtitle,
  run,
  render,
  unavailable,
}: {
  id: string;
  title: string;
  subtitle: string;
  run: Run<R>;
  render: (result: R) => ReactNode;
  unavailable?: ReactNode;
}) {
  return (
    <Card
      as="section"
      aria-labelledby={`${id}-heading`}
      className="space-y-3 p-4"
    >
      <div>
        <h2 id={`${id}-heading`} className="font-semibold">
          {title}
        </h2>
        <p className="text-xs text-fg-muted">{subtitle}</p>
      </div>
      {run.status === "idle" && (
        <p className="text-sm text-fg-muted">Not run yet.</p>
      )}
      {run.status === "running" && <p className="text-sm">Verifying…</p>}
      {run.status === "error" && (
        <p className="text-sm text-fail">Could not check: {run.message}</p>
      )}
      {run.status === "unavailable" && unavailable}
      {run.status === "done" && render(run.result)}
    </Card>
  );
}

function Verdict({ accepted, note }: { accepted: boolean; note?: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <StatusBadge status={accepted ? "pass" : "fail"}>
        {accepted ? "Accepted" : "Rejected"}
      </StatusBadge>
      {note && <span className="text-fg-muted">{note}</span>}
    </p>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-fg-muted">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
