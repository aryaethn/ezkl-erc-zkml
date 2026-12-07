import {
  chosenOptionId,
  DEFAULT_MAPPING_CHOICES,
  MAPPING_ISSUES,
  type IssueKind,
  type MappingChoices,
  type MappingIssue,
} from "@ezkl-erc-zkml/adapters";
import type { ActionDispatch } from "react";
import { SpecText } from "../../shared/SpecText";
import type { ChoiceChanged, DraftAction } from "../workbench/workbenchDraft";
import { describeTarget, standardName } from "./highlights";
import { ScanSearch } from "lucide-react";
import { Button } from "../../shared/ui/Button";

type MappingIssuesPanelProps = {
  choices: MappingChoices;
  dispatch: ActionDispatch<[action: DraftAction]>;
  /** The issue whose fields are outlined in the columns (UI state, M5). */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

const KIND_LABEL: Record<IssueKind, string> = {
  conflict: "Conflict",
  gap: "Gap",
  convention: "Convention",
};

const isChanged = (issue: MappingIssue, choices: MappingChoices) =>
  issue.choice !== undefined &&
  choices[issue.choice] !== DEFAULT_MAPPING_CHOICES[issue.choice];

export function MappingIssuesPanel({
  choices,
  dispatch,
  selectedId,
  onSelect,
}: MappingIssuesPanelProps) {
  const count = (kind: IssueKind) =>
    MAPPING_ISSUES.filter((issue) => issue.kind === kind).length;
  const changed = MAPPING_ISSUES.filter((issue) =>
    isChanged(issue, choices),
  ).length;

  return (
    <section aria-labelledby="mapping-issues-heading" className="space-y-2">
      <h3 id="mapping-issues-heading" className="font-semibold">
        Mapping issues
      </h3>
      <p className="text-xs text-fg-muted">
        {MAPPING_ISSUES.length} places where the standards need a choice:{" "}
        {count("conflict")} conflicts, {count("gap")} gaps,{" "}
        {count("convention")} conventions.
      </p>
      {changed > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-warn">
          {changed} changed from the kit's choice.
          <Button
            variant="quiet"
            size="sm"
            onClick={() => dispatch({ type: "choicesReset" })}
          >
            Reset choices
          </Button>
        </p>
      )}
      <ul className="space-y-2">
        {MAPPING_ISSUES.map((issue) => (
          <li key={issue.id}>
            <IssueItem
              issue={issue}
              choices={choices}
              dispatch={dispatch}
              selected={selectedId === issue.id}
              onToggleSelected={() =>
                onSelect(selectedId === issue.id ? null : issue.id)
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

type IssueItemProps = {
  issue: MappingIssue;
  choices: MappingChoices;
  dispatch: ActionDispatch<[action: DraftAction]>;
  selected: boolean;
  onToggleSelected: () => void;
};

function IssueItem({
  issue,
  choices,
  dispatch,
  selected,
  onToggleSelected,
}: IssueItemProps) {
  const chosen = chosenOptionId(issue, choices);
  const changed = isChanged(issue, choices);

  return (
    <details
      className={`rounded-lg border bg-surface-raised p-2.5 text-xs shadow-xs ${selected ? "border-accent" : "border-line"}`}
    >
      <summary className="min-h-6 cursor-pointer py-1">
        {/* Kind as a word, not only a colour. */}
        <span className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-[0.65rem] font-semibold tracking-wide text-fg-muted uppercase">
          {KIND_LABEL[issue.kind]}
        </span>{" "}
        <span className="font-semibold">{issue.title}</span>
        {issue.choice !== undefined && (
          <span className="text-fg-muted"> · live</span>
        )}
        {changed && <span className="text-warn"> · changed</span>}
        {selected && <span className="text-accent"> · shown</span>}
      </summary>

      <div className="mt-2 space-y-3">
        <p>{issue.problem}</p>

        {issue.quotes.map((quote) => (
          // <figure> + <figcaption>: a quote with its source, as one unit.
          <figure key={quote.text} className="space-y-0.5">
            <blockquote className="border-l-2 border-line pl-2 text-fg-muted">
              <SpecText text={quote.text} />
            </blockquote>
            <figcaption className="pl-2 font-semibold">
              {standardName(quote.standard)}
            </figcaption>
          </figure>
        ))}

        {issue.choice !== undefined ? (
          // Live: radios change the draft, and every column recomputes.
          <fieldset className="space-y-2">
            <legend className="mb-1 font-semibold">
              Resolution (changes the columns)
            </legend>
            {issue.options.map((option) => (
              <label key={option.id} className="flex items-start gap-2">
                <input
                  type="radio"
                  name={`choice-${issue.id}`}
                  checked={chosen === option.id}
                  onChange={() =>
                    // TypeScript can't tell that issue.choice and option.id
                    // come from the SAME issue (a "correlated union"), so it
                    // is asserted here, in one place.
                    dispatch({
                      type: "choiceChanged",
                      key: issue.choice,
                      value: option.id,
                    } as ChoiceChanged)
                  }
                  className="mt-0.5"
                />
                <span>
                  <span className="font-semibold">{option.label}</span>
                  {option.id === DEFAULT_MAPPING_CHOICES[issue.choice] &&
                    " (kit's choice)"}
                  <span className="block text-fg-muted">
                    {option.consequence}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <div className="space-y-1">
            <p className="font-semibold">
              Options (fixed in this version, decision {issue.decision})
            </p>
            <ul className="space-y-1">
              {issue.options.map((option) => (
                <li key={option.id}>
                  <span className="font-semibold">{option.label}</span>
                  {option.id === chosen && " (kit's choice)"}
                  <span className="block text-fg-muted">
                    {option.consequence}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p>
          <span className="font-semibold">Where: </span>
          {issue.affects.map(describeTarget).join(", ")}
        </p>
        {/* aria-pressed: a toggle button. Screen readers say "pressed". */}
        <Button
          size="sm"
          aria-pressed={selected}
          onClick={onToggleSelected}
          // Pressed looks pressed: accent border and text.
          className="aria-pressed:border-accent aria-pressed:text-accent"
        >
          <ScanSearch aria-hidden size={13} />
          Show in columns
        </Button>
      </div>
    </details>
  );
}
