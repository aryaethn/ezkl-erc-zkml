import type { ActionDispatch } from "react";
import { HexInput } from "../../shared/forms/HexInput";
import { TextInput } from "../../shared/forms/TextInput";
import {
  FIELD_SECTIONS,
  type DraftAction,
  type DraftState,
  type ParseResult,
} from "./envelopeDraft";

type EnvelopeEditorProps = {
  draft: DraftState;
  parsed: ParseResult;
  dispatch: ActionDispatch<[action: DraftAction]>;
  evidence: EvidenceSummary;
};

export type EvidenceSummary = {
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
}: EnvelopeEditorProps) {
  return (
    // A <form> groups the inputs for assistive tech. Pressing Enter in an input
    // SUBMITS a form, which by default reloads the page, so we cancel that.
    <form
      aria-label="Proof envelope"
      onSubmit={(event) => event.preventDefault()}
      className="space-y-6"
    >
      {FIELD_SECTIONS.map((section) => (
        // <fieldset> + <legend>: screen readers say "Model commitment, group"
        // before the first field, so each label has its context.
        <fieldset key={section.title} className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-fg-muted">
            {section.title}
          </legend>
          {section.fields.map((field) => {
            const shared = {
              label: field.label,
              value: draft.values[field.id],
              onChange: (value: string) =>
                dispatch({ type: "fieldChanged", field: field.id, value }),
              onBlur: () => dispatch({ type: "fieldLeft", field: field.id }),
              // Errors appear once a field has been left, not while first typing.
              error: draft.touched[field.id]
                ? parsed.errors[field.id]
                : undefined,
            };
            switch (field.kind) {
              case "text":
                return <TextInput key={field.id} {...shared} />;
              case "uint256":
                return (
                  <TextInput key={field.id} {...shared} inputMode="numeric" />
                );
              case "bytes32":
                return (
                  <HexInput key={field.id} {...shared} expectedBytes={32} />
                );
              case "bytes4":
                return (
                  <HexInput key={field.id} {...shared} expectedBytes={4} />
                );
              case "bytes":
                return <HexInput key={field.id} {...shared} />;
            }
          })}
        </fieldset>
      ))}

      <section aria-labelledby="evidence-heading" className="space-y-2 text-sm">
        <h3 id="evidence-heading" className="font-semibold text-fg-muted">
          Evidence (read-only)
        </h3>
        {/* <dl>: a description list, the semantic element for label/value
            pairs. Screen readers announce each <dd> with its <dt>. */}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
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
      </section>
    </form>
  );
}
