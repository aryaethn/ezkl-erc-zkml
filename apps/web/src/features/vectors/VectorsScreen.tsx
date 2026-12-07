import {
  buildVectorPack,
  serializeVectorPack,
  SPEC_PINS,
  VECTOR_CASES,
  toEzklProofJson,
  type AdapterOutcome,
  type StandardId,
  type VectorCase,
  type VerifyEvidence,
} from "@ezkl-erc-zkml/adapters";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { verifier, VerificationCancelled } from "../verify/verifierClient";
import { useWorkbench } from "../workbench/workbenchContext";
import { parseDraft, type DraftState } from "../workbench/workbenchDraft";

const STANDARDS = Object.keys(SPEC_PINS) as StandardId[];

/** Everything a pack depends on, as one string: equal key, equal pack. */
const inputsKeyOf = (draft: DraftState) =>
  JSON.stringify([
    draft.values,
    draft.evidence,
    draft.choices,
    draft.artifacts,
  ]);

// Progress is UI state: it only matters while this screen is open.
type Progress =
  | { status: "idle" }
  | { status: "running"; done: number }
  | { status: "error"; message: string };

export function VectorsScreen() {
  const { draft, dispatch, generatedPack, setGeneratedPack } = useWorkbench();
  const navigate = useNavigate();
  const [progress, setProgress] = useState<Progress>({ status: "idle" });

  // A ref, not state: whether a run is in flight never changes what is drawn
  // (progress does that); the cleanup below just needs to read it.
  const running = useRef(false);
  // Leaving the screen mid-run stops the worker, so nothing keeps working
  // for a screen that is gone.
  useEffect(
    () => () => {
      if (running.current) verifier.cancel();
    },
    [],
  );

  const { envelope, scenario } = parseDraft(draft);
  const source =
    draft.source.kind === "example"
      ? "Bundled example (tiny-linear)"
      : `Your files: ${draft.source.names.join(", ")}`;
  const stale =
    generatedPack !== null && generatedPack.inputsKey !== inputsKeyOf(draft);

  async function generate() {
    if (!envelope || !scenario) return;
    // The browser's way to verify: the same worker the Workbench uses.
    const verify: VerifyEvidence = async (proof, vkHash) => {
      try {
        const result = await verifier.verify({
          proofJson: toEzklProofJson(proof),
          vkHash,
          artifacts: draft.artifacts,
        });
        return { proofValid: result.proofValid, vkMatches: result.vkMatches };
      } catch (error) {
        if (error instanceof VerificationCancelled) throw error; // stop
        return null; // the worker could not check this evidence
      }
    };

    running.current = true;
    setProgress({ status: "running", done: 0 });
    try {
      const pack = await buildVectorPack(
        { envelope, scenario },
        draft.choices,
        verify,
        (done) => setProgress({ status: "running", done }),
      );
      setGeneratedPack({
        pack,
        json: serializeVectorPack(pack),
        inputsKey: inputsKeyOf(draft),
        source,
      });
      setProgress({ status: "idle" });
    } catch (error) {
      setProgress(
        error instanceof VerificationCancelled
          ? { status: "idle" }
          : {
              status: "error",
              message: error instanceof Error ? error.message : String(error),
            },
      );
    } finally {
      running.current = false;
    }
  }

  function download() {
    if (!generatedPack) return;
    // A Blob is file data in memory; an object URL lets a link point at it.
    // Clicking a temporary <a download> saves it, then the URL is freed.
    const url = URL.createObjectURL(
      new Blob([generatedPack.json], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = generatedPack.source.startsWith("Bundled")
      ? "tiny-linear.vectors.json"
      : "ezkl-erc-zkml.vectors.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function openInWorkbench(vectorCase: VectorCase) {
    dispatch({
      type: "caseLoaded",
      envelope: vectorCase.envelope,
      scenario: vectorCase.scenario,
      choices: generatedPack!.pack.mappingChoices,
    });
    await navigate({ to: "/workbench" });
  }

  const isRunning = progress.status === "running";

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 tabIndex={-1} className="text-2xl font-semibold">
          Vectors
        </h1>
        <p className="max-w-prose text-sm text-fg-muted">
          A vector pack is reusable test data: each case holds an envelope, a
          scenario, the real EZKL verification result, and what all four
          standards must output. Another implementation conforms when it
          produces the same values.
        </p>
      </div>

      <section aria-labelledby="generate-heading" className="space-y-2">
        <h2 id="generate-heading" className="text-lg font-semibold">
          Generate
        </h2>
        <p className="text-sm">
          Built from the Workbench: <strong>{source}</strong>, with its scenario
          and mapping choices. {VECTOR_CASES.length} cases, each verified in the
          Web Worker.
        </p>
        {envelope && scenario ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={generate}
              disabled={isRunning}
              className="rounded-md bg-accent px-3 py-1 text-sm text-on-accent disabled:opacity-50"
            >
              {generatedPack ? "Generate again" : "Generate pack"}
            </button>
            {isRunning && (
              <button
                type="button"
                onClick={() => verifier.cancel()}
                className="rounded-md border border-line px-3 py-1 text-sm"
              >
                Cancel
              </button>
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
        <p role="status" className="text-sm">
          {progress.status === "running"
            ? `Verifying case ${Math.min(progress.done + 1, VECTOR_CASES.length)} of ${VECTOR_CASES.length}…`
            : progress.status === "error"
              ? `Could not build the pack: ${progress.message}`
              : ""}
        </p>
      </section>

      {generatedPack && (
        <section aria-labelledby="pack-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="pack-heading" className="text-lg font-semibold">
              Pack
            </h2>
            <button
              type="button"
              onClick={download}
              className="rounded-md border border-line px-3 py-1 text-sm hover:bg-surface-sunken"
            >
              Download pack ({Math.round(generatedPack.json.length / 1024)} KB)
            </button>
          </div>
          <p className="text-sm text-fg-muted">
            From {generatedPack.source}. Format {generatedPack.pack.format}.
          </p>
          {stale && (
            <p className="text-sm text-warn">
              The Workbench has changed since this pack was built. Generate
              again to include the change.
            </p>
          )}
          {/* A real table: rows and columns ARE the data here. <caption>,
              <th scope> let screen readers announce "ERC-8274, column" with
              each cell. */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="mb-2 text-left text-sm text-fg-muted">
                Expected outcome of each case in each standard. Failures are
                expected: each invalid case must fail for its own reason.
              </caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="p-2">
                    Case
                  </th>
                  <th scope="col" className="p-2">
                    Verification
                  </th>
                  {STANDARDS.map((standard) => (
                    <th key={standard} scope="col" className="p-2">
                      {SPEC_PINS[standard].title.split(":")[0]}
                    </th>
                  ))}
                  <th scope="col" className="p-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {generatedPack.pack.cases.map((vectorCase) => (
                  <tr
                    key={vectorCase.id}
                    className="border-b border-line align-top"
                  >
                    <th scope="row" className="p-2 font-normal">
                      <span className="block font-semibold">
                        {vectorCase.title}
                      </span>
                      <span className="block text-fg-muted">
                        {vectorCase.description}
                      </span>
                    </th>
                    <td className="p-2">
                      {vectorCase.verification
                        ? `proof ${vectorCase.verification.proofValid ? "valid" : "rejected"}, vk ${vectorCase.verification.vkMatches ? "matches" : "differs"}`
                        : "could not check"}
                    </td>
                    {STANDARDS.map((standard) => (
                      <td key={standard} className="p-2">
                        <OutcomeCell
                          outcome={vectorCase.expected[standard].outcome}
                        />
                      </td>
                    ))}
                    <td className="p-2">
                      <button
                        type="button"
                        onClick={() => openInWorkbench(vectorCase)}
                        className="rounded-md border border-line px-2 py-0.5 whitespace-nowrap hover:bg-surface-sunken"
                      >
                        Open in Workbench
                        {/* Hidden text makes each button's name unique
                            ("Open in Workbench (Wrong nonce)") while it still
                            starts with the words on screen. Browsers add a
                            space before hidden text, so no leading ":". */}
                        <span className="sr-only">({vectorCase.title})</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function OutcomeCell({ outcome }: { outcome: AdapterOutcome }) {
  return (
    <>
      {/* Pass/fail as a word, not only a colour. */}
      <span
        className={`font-mono font-semibold uppercase ${outcome.pass ? "text-pass" : "text-fail"}`}
      >
        {outcome.pass ? "pass" : "fail"}
      </span>{" "}
      {outcome.value}
      {outcome.revert && (
        <span className="block font-mono break-all text-fg-muted">
          {outcome.revert.error}
        </span>
      )}
    </>
  );
}
