import type { ActionDispatch } from "react";
import { CheckboxInput } from "../../shared/forms/CheckboxInput";
import { HexInput } from "../../shared/forms/HexInput";
import { TextInput } from "../../shared/forms/TextInput";
import { HIGHLIGHT_CLASS } from "../issues/highlights";
import type {
  DraftAction,
  DraftState,
  ParseResult,
  Section,
} from "./workbenchDraft";

type FieldListProps = {
  sections: readonly Section[];
  draft: DraftState;
  errors: ParseResult["errors"];
  dispatch: ActionDispatch<[action: DraftAction]>;
  /** Field ids to outline (the selected mapping issue). */
  highlighted: ReadonlySet<string>;
};

// Renders any list of field sections. Owns no state: it shows `draft` and
// reports what the user did through `dispatch`.
export function FieldList({
  sections,
  draft,
  errors,
  dispatch,
  highlighted,
}: FieldListProps) {
  return sections.map((section) => (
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
          error: draft.touched[field.id] ? errors[field.id] : undefined,
          placeholder: draft.hints[field.id],
        };
        const input = (() => {
          switch (field.kind) {
            case "text":
              return <TextInput {...shared} />;
            case "uint256":
              return <TextInput {...shared} inputMode="numeric" />;
            case "bytes32":
              return <HexInput {...shared} expectedBytes={32} />;
            case "bytes4":
              return <HexInput {...shared} expectedBytes={4} />;
            case "address":
              return <HexInput {...shared} expectedBytes={20} />;
            case "bytes":
              return <HexInput {...shared} />;
            case "boolean":
              return (
                <CheckboxInput
                  label={field.label}
                  checked={shared.value === "true"}
                  onChange={(checked) => shared.onChange(String(checked))}
                />
              );
          }
        })();
        return (
          <div
            key={field.id}
            className={highlighted.has(field.id) ? HIGHLIGHT_CLASS : undefined}
          >
            {input}
          </div>
        );
      })}
    </fieldset>
  ));
}
