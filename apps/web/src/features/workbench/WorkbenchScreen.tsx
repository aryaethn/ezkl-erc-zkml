import { decodeEzklOutput, summarizeProof } from "@ezkl-erc-zkml/adapters";
import { useReducer } from "react";
import { EnvelopeEditor } from "./EnvelopeEditor";
import { draftReducer, initialDraft, parseDraft } from "./envelopeDraft";

export function WorkbenchScreen() {
  // The ONLY state on this screen: the draft. Everything else is derived.
  const [draft, dispatch] = useReducer(draftReducer, initialDraft);

  // Derived during render, on every render. Both are cheap (microseconds), so
  // no useMemo: memoize only when a measurement says it is needed.
  const parsed = parseDraft(draft);
  const { backend, proof } = draft.evidence;
  const evidence = {
    backend,
    proof: {
      ...summarizeProof(proof.bytes),
      instances: proof.instances.length,
    },
    // Decoded from the CLAIMED output field, so editing it changes this number.
    claimedOutput: parsed.envelope
      ? decodeEzklOutput(parsed.envelope.inference.output, backend.outputScale)
      : null,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 tabIndex={-1} className="text-2xl font-semibold">
          Workbench
        </h1>
        <button
          type="button"
          onClick={() => dispatch({ type: "exampleLoaded" })}
          className="rounded-md border border-line px-3 py-1 text-sm hover:bg-surface-sunken"
        >
          Reset to example
        </button>
      </div>

      {/* Three columns on wide screens, stacked on narrow ones.
          minmax(0, …): a grid column's minimum is normally its content's width,
          and one long hex string would then stretch the column off-screen. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)_minmax(0,16rem)]">
        <section aria-labelledby="envelope-heading" className="space-y-3">
          <h2 id="envelope-heading" className="text-lg font-semibold">
            Envelope
          </h2>
          <EnvelopeEditor
            draft={draft}
            parsed={parsed}
            dispatch={dispatch}
            evidence={evidence}
          />
        </section>

        <section
          aria-labelledby="standards-heading"
          className="min-w-0 space-y-3"
        >
          <h2 id="standards-heading" className="text-lg font-semibold">
            Standards
          </h2>
          <p className="text-sm text-fg-muted">
            The four ERC columns arrive in Phase 4. Until then, the parsed
            envelope they will read, live:
          </p>
          <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-3 font-mono text-xs">
            {parsed.envelope
              ? JSON.stringify(
                  {
                    ...parsed.envelope,
                    proof: {
                      bytes: `${evidence.proof.bytes} bytes…`,
                      instances: parsed.envelope.proof.instances,
                    },
                  },
                  null,
                  2,
                )
              : "Envelope invalid: fix the highlighted fields."}
          </pre>
        </section>

        <section aria-labelledby="issues-heading" className="space-y-3">
          <h2 id="issues-heading" className="text-lg font-semibold">
            Issues
          </h2>
          {/* role="status": a live region. Screen readers announce changes to
              its text without moving focus. */}
          <p
            role="status"
            className={parsed.errorCount ? "text-fail" : "text-pass"}
          >
            {parsed.errorCount
              ? `${parsed.errorCount} invalid field${parsed.errorCount === 1 ? "" : "s"}`
              : "Envelope valid"}
          </p>
          <p className="text-sm text-fg-muted">
            Mapping issues arrive in Phase 8.
          </p>
        </section>
      </div>
    </div>
  );
}
