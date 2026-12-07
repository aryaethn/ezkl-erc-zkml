import type { ActionDispatch } from "react";
import { FieldList } from "./FieldList";
import {
  SCENARIO_SECTIONS,
  type DraftAction,
  type DraftState,
  type ParseResult,
} from "./workbenchDraft";

type ScenarioEditorProps = {
  draft: DraftState;
  parsed: ParseResult;
  dispatch: ActionDispatch<[action: DraftAction]>;
  highlighted: ReadonlySet<string>;
};

// The scenario: where and how the inference is used (chain, ids, contracts).
// <details>/<summary>: a native disclosure widget. Keyboard and screen-reader
// support ("collapsed / expanded") come with the element, no JavaScript needed.
export function ScenarioEditor({
  draft,
  parsed,
  dispatch,
  highlighted,
}: ScenarioEditorProps) {
  const scenarioErrors = Object.keys(parsed.errors).filter((id) =>
    id.startsWith("scenario."),
  ).length;
  // A collapsed section hides its outlines, so the summary says so.
  const shown = [...highlighted].filter((id) =>
    id.startsWith("scenario."),
  ).length;
  return (
    <details className="rounded-lg border border-line p-3">
      <summary className="min-h-6 cursor-pointer py-1 text-sm font-semibold">
        Scenario
        {scenarioErrors > 0 && (
          <span className="text-fail"> ({scenarioErrors} invalid)</span>
        )}
        {shown > 0 && (
          <span className="text-accent"> · {shown} shown inside</span>
        )}
      </summary>
      <form
        aria-label="Scenario"
        onSubmit={(event) => event.preventDefault()}
        className="mt-3 space-y-6"
      >
        <FieldList
          sections={SCENARIO_SECTIONS}
          draft={draft}
          errors={parsed.errors}
          dispatch={dispatch}
          highlighted={highlighted}
        />
      </form>
    </details>
  );
}
