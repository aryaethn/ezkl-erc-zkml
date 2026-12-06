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
  proofSummary: { bytes: number; keccak256: string };
};

// Renders every field from FIELD_SECTIONS. It owns no state: it shows `draft`
// and reports what the user did through `dispatch`.
export function EnvelopeEditor({
  draft,
  parsed,
  dispatch,
  proofSummary,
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
            return field.kind === "text" ? (
              <TextInput key={field.id} {...shared} />
            ) : (
              <HexInput
                key={field.id}
                {...shared}
                expectedBytes={field.kind === "bytes32" ? 32 : undefined}
              />
            );
          })}
        </fieldset>
      ))}

      <section aria-label="Proof" className="space-y-1 text-sm">
        <h3 className="font-semibold text-fg-muted">Proof</h3>
        <p>
          {proofSummary.bytes} bytes, keccak256{" "}
          <code className="font-mono break-all text-xs">
            {proofSummary.keccak256}
          </code>
        </p>
      </section>
    </form>
  );
}
