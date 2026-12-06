import type { ActionDispatch, ReactNode } from "react";
import { FieldList } from "./FieldList";
import {
  ENVELOPE_SECTIONS,
  type DraftAction,
  type DraftState,
  type ParseResult,
} from "./workbenchDraft";

type EnvelopeEditorProps = {
  draft: DraftState;
  parsed: ParseResult;
  dispatch: ActionDispatch<[action: DraftAction]>;
  evidence: EvidenceSummary;
  /** Slot: the verification UI, rendered under the evidence. */
  verification: ReactNode;
  highlighted: ReadonlySet<string>;
};

export type EvidenceSummary = {
  source: string;
  /** Trust note about the SRS the proof is verified against (K5). */
  srs: { text: string; warn: boolean };
  backend: { id: string; version: string; outputScale: number };
  proof: { bytes: number; keccak256: string; instances: number };
  /** Decoded from the claimed output; null if it doesn't decode. */
  claimedOutput: number[] | null;
};

// Renders every field from FIELD_SECTIONS. It owns no state: it shows `draft`
// and reports what the user did through `dispatch`.
export function EnvelopeEditor({
  draft,
  parsed,
  dispatch,
  evidence,
  verification,
  highlighted,
}: EnvelopeEditorProps) {
  return (
    // A <form> groups the inputs for assistive tech. Pressing Enter in an input
    // SUBMITS a form, which by default reloads the page, so we cancel that.
    <form
      aria-label="Proof envelope"
      onSubmit={(event) => event.preventDefault()}
      className="space-y-6"
    >
      <FieldList
        sections={ENVELOPE_SECTIONS}
        draft={draft}
        errors={parsed.errors}
        dispatch={dispatch}
        highlighted={highlighted}
      />

      <section aria-labelledby="evidence-heading" className="space-y-2 text-sm">
        <h3 id="evidence-heading" className="font-semibold text-fg-muted">
          Evidence (read-only)
        </h3>
        {/* <dl>: a description list, the semantic element for label/value
            pairs. Screen readers announce each <dd> with its <dt>. */}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
          <dt className="text-fg-muted">Source</dt>
          <dd>{evidence.source}</dd>
          <dt className="text-fg-muted">SRS</dt>
          <dd className={evidence.srs.warn ? "text-warn" : undefined}>
            {evidence.srs.text}
          </dd>
          <dt className="text-fg-muted">Backend</dt>
          <dd>
            EZKL {evidence.backend.version}, output scale 2^
            {evidence.backend.outputScale}
          </dd>
          <dt className="text-fg-muted">Proof</dt>
          <dd>
            {evidence.proof.bytes} bytes, keccak256{" "}
            <code className="font-mono text-xs break-all">
              {evidence.proof.keccak256}
            </code>
          </dd>
          <dt className="text-fg-muted">Instances</dt>
          <dd>{evidence.proof.instances} (input hash, then outputs)</dd>
          <dt className="text-fg-muted">Claimed output</dt>
          <dd className="font-mono">
            {evidence.claimedOutput
              ? evidence.claimedOutput.join(", ")
              : "does not decode as uint256[]"}
          </dd>
        </dl>
        {verification}
      </section>
    </form>
  );
}
