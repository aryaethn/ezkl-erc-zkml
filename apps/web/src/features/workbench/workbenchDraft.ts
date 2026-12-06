import {
  defaultScenario,
  envelopeSchema,
  ezklV22TinyLinear,
  normalizeHex,
  scenarioSchema,
  type Envelope,
  type Scenario,
} from "@ezkl-erc-zkml/adapters";

// The Workbench's editable state: the envelope's claims AND the scenario.
// Both are edited as strings in one draft; both are parsed into typed values
// on every render. Nothing typed is ever stored, only derived.

// --- Fields: the single source of truth for the forms -------------------------
// Each id is a dotted path. Envelope ids are paths in the Envelope
// ("model.vkHash"); scenario ids start with "scenario." ("scenario.jobId").
// The same paths come back in schema errors, which is how errors find fields.

type FieldKind =
  "bytes32" | "bytes4" | "bytes" | "address" | "uint256" | "text";
type FieldDef = {
  readonly id: string;
  readonly label: string;
  readonly kind: FieldKind;
};
type SectionDef = {
  readonly title: string;
  readonly fields: readonly FieldDef[];
};

export const ENVELOPE_SECTIONS = [
  {
    title: "Model commitment",
    fields: [
      { id: "model.modelId", label: "modelId", kind: "uint256" },
      { id: "model.modelHash", label: "modelHash", kind: "bytes32" },
      { id: "model.circuitHash", label: "circuitHash", kind: "bytes32" },
      { id: "model.vkHash", label: "vkHash", kind: "bytes32" },
      { id: "model.proofSystemId", label: "proofSystemId", kind: "bytes4" },
      { id: "model.uri", label: "uri", kind: "text" },
    ],
  },
  {
    title: "Inference claim",
    fields: [
      { id: "inference.nonce", label: "nonce", kind: "bytes32" },
      {
        id: "inference.inputCommitment",
        label: "inputCommitment",
        kind: "bytes32",
      },
      { id: "inference.output", label: "output", kind: "bytes" },
    ],
  },
] as const satisfies readonly SectionDef[];

export const SCENARIO_SECTIONS = [
  {
    title: "Chain and identities",
    fields: [
      { id: "scenario.chain", label: "chain (CAIP-2)", kind: "text" },
      { id: "scenario.agentId", label: "agentId (ERC-8004)", kind: "uint256" },
      { id: "scenario.jobId", label: "jobId (ERC-8183)", kind: "uint256" },
      {
        id: "scenario.blockTimestamp",
        label: "block timestamp",
        kind: "uint256",
      },
    ],
  },
  {
    title: "Contracts",
    fields: [
      {
        id: "scenario.contracts.erc7992Registry",
        label: "ERC-7992 registry",
        kind: "address",
      },
      {
        id: "scenario.contracts.erc7992Verifier",
        label: "ERC-7992 verifier",
        kind: "address",
      },
      {
        id: "scenario.contracts.erc8274ProofVerifier",
        label: "ERC-8274 proof verifier",
        kind: "address",
      },
      {
        id: "scenario.contracts.erc8274AgentVerifier",
        label: "ERC-8274 agent verifier",
        kind: "address",
      },
      {
        id: "scenario.contracts.erc8004ValidationRegistry",
        label: "ERC-8004 validation registry",
        kind: "address",
      },
      {
        id: "scenario.contracts.erc8183Commerce",
        label: "ERC-8183 commerce",
        kind: "address",
      },
      {
        id: "scenario.contracts.erc8183Evaluator",
        label: "ERC-8183 evaluator",
        kind: "address",
      },
    ],
  },
  {
    title: "ERC-8004 validation",
    fields: [
      { id: "scenario.validator", label: "validator", kind: "address" },
      { id: "scenario.requestURI", label: "requestURI", kind: "text" },
      { id: "scenario.responseURI", label: "responseURI", kind: "text" },
    ],
  },
] as const satisfies readonly SectionDef[];

type EnvelopeField = (typeof ENVELOPE_SECTIONS)[number]["fields"][number];
type ScenarioField = (typeof SCENARIO_SECTIONS)[number]["fields"][number];
export type Field = EnvelopeField | ScenarioField;
export type FieldId = Field["id"];
export type Section = { title: string; fields: readonly Field[] };

const ALL_FIELDS: readonly Field[] = [
  ...ENVELOPE_SECTIONS,
  ...SCENARIO_SECTIONS,
].flatMap((section): readonly Field[] => section.fields);

// --- Paths --------------------------------------------------------------------

function getPath(source: unknown, path: string): string {
  const value = path
    .split(".")
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)[key],
      source,
    );
  return String(value);
}

function setPath(
  target: Record<string, unknown>,
  path: string,
  value: string,
): void {
  const keys = path.split(".");
  const last = keys.pop()!;
  let node = target;
  for (const key of keys) node = (node[key] ??= {}) as Record<string, unknown>;
  node[last] = value;
}

const isHexKind = (kind: FieldKind) => kind !== "uint256" && kind !== "text";

// --- State --------------------------------------------------------------------

export type DraftState = {
  /** Exactly what is typed in each input: may be half-finished or invalid. */
  values: Record<FieldId, string>;
  /** Fields the user has left at least once; errors show only for these. */
  touched: Partial<Record<FieldId, true>>;
  /** Evidence, not claims: read-only here (Phase 7 replaces it via artifact intake). */
  evidence: Pick<Envelope, "backend" | "proof">;
};

function draftFrom(envelope: Envelope, scenario: Scenario): DraftState {
  const values = {} as Record<FieldId, string>;
  for (const field of ALL_FIELDS) {
    values[field.id] = field.id.startsWith("scenario.")
      ? getPath(scenario, field.id.slice("scenario.".length))
      : getPath(envelope, field.id);
  }
  return {
    values,
    touched: {},
    evidence: { backend: envelope.backend, proof: envelope.proof },
  };
}

export const initialDraft = draftFrom(ezklV22TinyLinear, defaultScenario);

// --- Reducer ------------------------------------------------------------------
// Actions are named as EVENTS (what happened), not commands (what to do).

export type DraftAction =
  | { type: "fieldChanged"; field: FieldId; value: string }
  | { type: "fieldLeft"; field: FieldId }
  | { type: "exampleLoaded" };

// A reducer is a pure function: (old state, event) -> new state. It never
// mutates `state`; it returns a new object, which is how React notices change.
export function draftReducer(
  state: DraftState,
  action: DraftAction,
): DraftState {
  switch (action.type) {
    case "fieldChanged":
      return {
        ...state,
        values: { ...state.values, [action.field]: action.value },
      };
    case "fieldLeft":
      return { ...state, touched: { ...state.touched, [action.field]: true } };
    case "exampleLoaded":
      return initialDraft;
  }
}

// --- Parsing: draft -> typed envelope + scenario -------------------------------
// Lenient UI, strict domain: normalize what was typed, then validate with the
// package's schemas. The result is DERIVED from the draft, never stored.

export type ParseResult = {
  envelope: Envelope | null;
  scenario: Scenario | null;
  errors: Partial<Record<FieldId, string>>;
  errorCount: number;
};

export function parseDraft(draft: DraftState): ParseResult {
  const envelopeCandidate: Record<string, unknown> = { ...draft.evidence };
  const scenarioCandidate: Record<string, unknown> = {};
  for (const field of ALL_FIELDS) {
    const raw = draft.values[field.id];
    const value = isHexKind(field.kind) ? normalizeHex(raw) : raw.trim();
    if (field.id.startsWith("scenario."))
      setPath(scenarioCandidate, field.id.slice("scenario.".length), value);
    else setPath(envelopeCandidate, field.id, value);
  }

  const errors: Partial<Record<FieldId, string>> = {};
  const collect = (
    issues: { path: PropertyKey[]; message: string }[],
    prefix: string,
  ) => {
    for (const issue of issues) {
      const id = (prefix + issue.path.join(".")) as FieldId;
      errors[id] ??= issue.message; // keep the first message per field
    }
  };

  const envelope = envelopeSchema.safeParse(envelopeCandidate);
  const scenario = scenarioSchema.safeParse(scenarioCandidate);
  if (!envelope.success) collect(envelope.error.issues, "");
  if (!scenario.success) collect(scenario.error.issues, "scenario.");

  return {
    envelope: envelope.success ? envelope.data : null,
    scenario: scenario.success ? scenario.data : null,
    errors,
    // Count FIELDS, not issues: one field can fail more than one check.
    errorCount: Object.keys(errors).length,
  };
}
