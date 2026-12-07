import {
  ADAPTERS,
  decodeEzklOutput,
  MAPPING_ISSUES,
  summarizeProof,
  toEzklProofJson,
  type AdapterResult,
  type ProofVerification,
} from "@ezkl-erc-zkml/adapters";
import { useState } from "react";
import { highlightsFor } from "../issues/highlights";
import { MappingIssuesPanel } from "../issues/MappingIssuesPanel";
import { useProofVerification } from "../verify/useProofVerification";
import { VerifyPanel } from "../verify/VerifyPanel";
import { EnvelopeEditor } from "./EnvelopeEditor";
import { ScenarioEditor } from "./ScenarioEditor";
import { StandardColumn } from "./StandardColumn";
import { useWorkbench } from "./workbenchContext";
import { parseDraft } from "./workbenchDraft";
import { useDryRun } from "./useDryRun";
import { Play, RotateCcw } from "lucide-react";
import { Button } from "../../shared/ui/Button";
import { StatusBadge } from "../../shared/ui/StatusBadge";

export function WorkbenchScreen() {
  // The draft lives in WorkbenchProvider (shared with Home). Everything below
  // is derived from it.
  const { draft, dispatch } = useWorkbench();

  // Which mapping issue is outlined in the columns. UI state: it changes what
  // is SHOWN, not what is computed, so it stays local to this screen (and is
  // forgotten on leaving it), unlike draft.choices, which lives in the draft.
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const highlights = highlightsFor(
    MAPPING_ISSUES.find((issue) => issue.id === selectedIssueId),
  );

  // Derived on every render (P3: all four adapters take ~1 ms, so no memo
  // until a measurement says otherwise).
  const parsed = parseDraft(draft);
  const { envelope, scenario } = parsed;
  const { backend, proof } = draft.evidence;
  const proofSummary = summarizeProof(proof.bytes);

  // Phase 6: a real verdict. The key names what a result is ABOUT: the
  // evidence, plus the claimed vkHash (the ModelMismatch check depends on it).
  // Editing other claims keeps the verdict: the proof itself did not change.
  const verificationKey = `${proofSummary.keccak256}:${proof.instances.join(",")}:${envelope?.model.vkHash}:${Object.values(draft.artifacts).join(",")}`;
  const verification = useProofVerification(verificationKey);
  const verified: ProofVerification | undefined =
    verification.state.status === "done"
      ? {
          proofValid: verification.state.result.proofValid,
          vkMatches: verification.state.result.vkMatches,
          reason: verification.state.result.reason,
        }
      : undefined;

  // Step F: the dry run. Its key names ALL its inputs (every field, the
  // choices, the files), so any edit hides an old result instead of letting
  // it describe calldata that has since changed.
  const dryRunKey = `${verificationKey}|${JSON.stringify(draft.values)}|${JSON.stringify(draft.choices)}`;
  const dryRun = useDryRun(dryRunKey);
  const verifierUrl = draft.artifacts.verifier;

  async function startDryRun() {
    if (!envelope || !scenario || !verifierUrl) return;
    // The chain checks the real proof, so the predictions need the real
    // verification result: verify first if that hasn't happened yet.
    let result = verified;
    if (!result) {
      const fresh = await verification.run({
        proofJson: toEzklProofJson(proof),
        vkHash: envelope.model.vkHash,
        artifacts: draft.artifacts,
      });
      if (!fresh) return;
      result = fresh;
    }
    await dryRun.run({
      envelope,
      scenario,
      choices: draft.choices,
      verification: {
        proofValid: result.proofValid,
        vkMatches: result.vkMatches,
      },
      verifierUrl,
    });
  }

  const dryRunCalls =
    dryRun.state.status === "done"
      ? Object.values(dryRun.state.run).flatMap((s) =>
          s.status === "ran" ? s.calls : [],
        )
      : [];
  const dryRunDiffer = dryRunCalls.filter((call) => !call.matches).length;
  const dryRunStatus =
    dryRun.state.status === "running" || verification.state.status === "running"
      ? "Dry-running the four standards' calls in an in-memory EVM…"
      : dryRun.state.status === "done"
        ? dryRunDiffer
          ? `${dryRunDiffer} of ${dryRunCalls.length} executed calls differ from the predictions.`
          : `All ${dryRunCalls.length} executed calls behaved as predicted (${Math.round(dryRun.state.ms)} ms).`
        : dryRun.state.status === "error"
          ? `Dry run failed: ${dryRun.state.message}`
          : !verifierUrl
            ? "The dry run needs the compiled verifier (verifier.bin): add it on Home."
            : "";

  const results: AdapterResult[] =
    envelope && scenario
      ? Object.values(ADAPTERS).map((adapter) =>
          adapter(envelope, scenario, verified, draft.choices),
        )
      : [];

  const evidence = {
    source:
      draft.source.kind === "example"
        ? "Bundled example (tiny-linear)"
        : `Your files: ${draft.source.names.join(", ")}`,
    srs:
      draft.source.kind === "example"
        ? {
            text: "TEST SRS made for the example (insecure). Fine for a demo, never for real proofs.",
            warn: true,
          }
        : {
            text: `SHA-256 ${draft.source.srsSha256.slice(0, 16)}…: a proof is only as trustworthy as its SRS. Check this hash against a public ceremony.`,
            warn: true,
          },
    backend,
    proof: { ...proofSummary, instances: proof.instances.length },
    // Decoded from the CLAIMED output field, so editing it changes this number.
    claimedOutput: envelope
      ? decodeEzklOutput(envelope.inference.output, backend.outputScale)
      : null,
  };

  const problems = results.flatMap((result) =>
    result.checks
      .filter((check) => check.status === "fail" || check.status === "warn")
      .map((check) => ({
        ...check,
        standard: result.pin.title.split(":")[0]!,
      })),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 tabIndex={-1} className="text-2xl font-semibold">
          Workbench
        </h1>
        <Button onClick={() => dispatch({ type: "exampleLoaded" })}>
          <RotateCcw aria-hidden size={14} />
          Reset to example
        </Button>
      </div>

      {/* Three regions on wide screens, stacked on narrow ones.
          minmax(0, …): a grid column's minimum is normally its content's width,
          and one long hex string would then stretch the column off-screen. */}
      {/* lg (1024-1279): Envelope | Standards, Issues below both.
          xl (1280+): three regions, Issues sticky on the right. Three regions
          at 1024 left each standard 144 px wide (found 2026-12-07). */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_minmax(0,20rem)]">
        <section aria-labelledby="envelope-heading" className="space-y-3">
          <h2 id="envelope-heading" className="text-lg font-semibold">
            Envelope
          </h2>
          <EnvelopeEditor
            draft={draft}
            parsed={parsed}
            dispatch={dispatch}
            highlighted={highlights.fields}
            evidence={evidence}
            verification={
              <VerifyPanel
                state={verification.state}
                onVerify={() =>
                  envelope &&
                  verification.run({
                    proofJson: toEzklProofJson(proof),
                    vkHash: envelope.model.vkHash,
                    artifacts: draft.artifacts,
                  })
                }
                onCancel={verification.cancel}
              />
            }
          />
          <ScenarioEditor
            draft={draft}
            parsed={parsed}
            dispatch={dispatch}
            highlighted={highlights.fields}
          />
        </section>

        <section
          aria-labelledby="standards-heading"
          className="@container min-w-0 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="standards-heading" className="text-lg font-semibold">
              Standards
            </h2>
            <Button
              size="sm"
              onClick={startDryRun}
              disabled={
                !envelope ||
                !scenario ||
                !verifierUrl ||
                dryRun.state.status === "running"
              }
            >
              <Play aria-hidden size={13} />
              Dry-run in EVM
            </Button>
          </div>
          {/* A live region: the summary is announced when the run ends. */}
          <p
            role="status"
            className={`text-xs ${dryRunDiffer ? "text-fail" : "text-fg-muted"}`}
          >
            {dryRunStatus}
          </p>
          {results.length === 0 ? (
            <p className="text-sm text-fail">
              Fix the invalid fields to see the four standards.
            </p>
          ) : (
            // Container queries (@container on the section): the number of
            // columns follows the Standards region's OWN width, not the
            // window's, because that region is narrow or wide depending on
            // what sits beside it. 1 column, 2 from 36rem, 4 from 72rem.
            <div className="grid gap-4 @xl:grid-cols-2 @6xl:grid-cols-4">
              {results.map((result) => (
                <StandardColumn
                  key={result.pin.standard}
                  result={result}
                  highlighted={highlights.byStandard[result.pin.standard]}
                  dryRun={
                    dryRun.state.status === "done"
                      ? dryRun.state.run[result.pin.standard]
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </section>

        {/* Sticky on xl screens: it stays in view while the columns
            scroll, so "Show in columns" outlines appear next to the issue
            (decision B5). self-start: a grid item stretches to the row's
            height by default, and a full-height item has nowhere to stick. */}
        <section
          aria-labelledby="issues-heading"
          className="space-y-3 lg:col-span-2 xl:sticky xl:top-4 xl:col-span-1 xl:max-h-[calc(100dvh-2rem)] xl:self-start xl:overflow-y-auto xl:pr-1"
        >
          <h2 id="issues-heading" className="text-lg font-semibold">
            Issues
          </h2>
          {/* role="status": a live region. Screen readers announce changes to
              its text without moving focus. */}
          <p role="status">
            <StatusBadge
              status={parsed.errorCount || problems.length ? "fail" : "pass"}
            >
              {parsed.errorCount
                ? `${parsed.errorCount} invalid field${parsed.errorCount === 1 ? "" : "s"}`
                : problems.length
                  ? `${problems.length} failing check${problems.length === 1 ? "" : "s"}`
                  : "All four standards pass"}
            </StatusBadge>
          </p>
          <ul className="space-y-2 text-sm">
            {problems.map((problem) => (
              <li key={`${problem.standard}-${problem.id}`}>
                <span className="font-semibold">{problem.standard}</span>:{" "}
                {problem.message}
              </li>
            ))}
          </ul>
          <MappingIssuesPanel
            choices={draft.choices}
            dispatch={dispatch}
            selectedId={selectedIssueId}
            onSelect={setSelectedIssueId}
          />
        </section>
      </div>
    </div>
  );
}
