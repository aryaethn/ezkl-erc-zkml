import {
  SPEC_PINS,
  type IssueTarget,
  type MappingIssue,
  type StandardId,
} from "@ezkl-erc-zkml/adapters";

// What to outline for the selected mapping issue (M5). Derived from the
// selection on every render, never stored.

export type Highlights = {
  /** Workbench field ids ("inference.output", "scenario.agentId"). */
  fields: ReadonlySet<string>;
  /** Argument and record names, per standard column. */
  byStandard: Record<StandardId, ReadonlySet<string>>;
};

const NONE: ReadonlySet<string> = new Set();

export function highlightsFor(issue: MappingIssue | undefined): Highlights {
  const targets = issue?.affects ?? [];
  const names = (standard: StandardId) =>
    new Set(targets.flatMap((t) => (t.in === standard ? [t.name] : [])));
  return {
    fields: new Set(
      targets.flatMap((t) => (t.in === "envelope" ? [t.field] : [])),
    ),
    byStandard: {
      erc7992: issue ? names("erc7992") : NONE,
      erc8274: issue ? names("erc8274") : NONE,
      erc8004: issue ? names("erc8004") : NONE,
      erc8183: issue ? names("erc8183") : NONE,
    },
  };
}

/** "ERC-8274" from "erc8274". */
export const standardName = (standard: StandardId) =>
  SPEC_PINS[standard].title.split(":")[0]!;

/** A target in words, for the issue text ("ERC-8274 inputHash"). */
export const describeTarget = (target: IssueTarget) =>
  target.in === "envelope"
    ? `${target.field.startsWith("scenario.") ? "Scenario" : "Envelope"} ${target.field.split(".").pop()}`
    : `${standardName(target.in)} ${target.name}`;

/** Shared outline for anything highlighted. */
export const HIGHLIGHT_CLASS =
  "rounded-sm outline-2 outline-offset-2 outline-accent";
