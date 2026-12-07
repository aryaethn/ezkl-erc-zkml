import {
  DEFAULT_MAPPING_CHOICES,
  defaultScenario,
  type EzklLoad,
  envelopeSchema,
  ezklV22TinyLinear,
  normalizeHex,
  scenarioSchema,
  type Envelope,
  type MappingChoices,
  type Scenario,
} from "@ezkl-erc-zkml/adapters";
import { EXAMPLE_ARTIFACTS } from "../verify/exampleArtifacts";
import type { ArtifactUrls } from "../verify/protocol";

// The Workbench's editable state: the envelope's claims AND the scenario.
// Both are edited as strings in one draft; both are parsed into typed values
// on every render. Nothing typed is ever stored, only derived.

// --- Fields: the single source of truth for the forms -------------------------
// Each id is a dotted path. Envelope ids are paths in the Envelope
// ("model.vkHash"); scenario ids start with "scenario." ("scenario.jobId").
// The same paths come back in schema errors, which is how errors find fields.

type FieldKind =
  "bytes32" | "bytes4" | "bytes" | "address" | "uint256" | "text" | "boolean"; // stored as "true" / "false", like every other draft value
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
    title: "ERC-7992 registry state",
    fields: [
      {
        id: "scenario.modelDeprecated",
        label: "model deprecated",
        kind: "boolean",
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
  value: unknown,
): void {
  const keys = path.split(".");
  const last = keys.pop()!;
  let node = target;
  for (const key of keys) node = (node[key] ??= {}) as Record<string, unknown>;
  node[last] = value;
}

const isHexKind = (kind: FieldKind) =>
  kind !== "uint256" && kind !== "text" && kind !== "boolean";

/** Lenient UI, strict domain: turn what was typed into what the schema takes. */
function normalize(kind: FieldKind, raw: string): unknown {
  if (kind === "boolean") return raw === "true";
  return isHexKind(kind) ? normalizeHex(raw) : raw.trim();
}

// --- State --------------------------------------------------------------------

export type DraftState = {
  /** Exactly what is typed in each input: may be half-finished or invalid. */
  values: Record<FieldId, string>;
  /** Fields the user has left at least once; errors show only for these. */
  touched: Partial<Record<FieldId, true>>;
  /** Evidence, not claims: read-only here, replaced by loading files on Home. */
  evidence: Pick<Envelope, "backend" | "proof">;
  /** The files the worker verifies with (vk, settings, SRS). */
  artifacts: ArtifactUrls;
  /** Where the evidence came from. */
  source: DraftSource;
  /** Placeholder text for fields that could not be derived (K4). */
  hints: Partial<Record<FieldId, string>>;
  /**
   * How the live mapping issues are resolved (Phase 8). Domain state, like the
   * fields: it changes what the adapters output, so it lives in the draft.
   */
  choices: MappingChoices;
};

export type DraftSource =
  | { kind: "example" }
  | {
      kind: "files";
      names: string[];
      /** SHA-256 of the SRS file, shown so it can be compared (K5). */
      srsSha256: string;
    };

/** Every field's text, read from a typed envelope and scenario. */
function valuesFrom(
  envelope: Envelope,
  scenario: Scenario,
): Record<FieldId, string> {
  const values = {} as Record<FieldId, string>;
  for (const field of ALL_FIELDS) {
    values[field.id] = field.id.startsWith("scenario.")
      ? getPath(scenario, field.id.slice("scenario.".length))
      : getPath(envelope, field.id);
  }
  return values;
}

function draftFrom(envelope: Envelope, scenario: Scenario): DraftState {
  return {
    values: valuesFrom(envelope, scenario),
    touched: {},
    evidence: { backend: envelope.backend, proof: envelope.proof },
    artifacts: EXAMPLE_ARTIFACTS,
    source: { kind: "example" },
    hints: {},
    choices: DEFAULT_MAPPING_CHOICES,
  };
}

export const initialDraft = draftFrom(ezklV22TinyLinear, defaultScenario);

// --- Reducer ------------------------------------------------------------------
// Actions are named as EVENTS (what happened), not commands (what to do).

export type DraftAction =
  | { type: "fieldChanged"; field: FieldId; value: string }
  | { type: "fieldLeft"; field: FieldId }
  | { type: "exampleLoaded" }
  | ChoiceChanged
  | { type: "choicesReset" }
  | {
      /** A conformance-vector case opened from the Vectors screen (V6). */
      type: "caseLoaded";
      envelope: Envelope;
      scenario: Scenario;
      choices: MappingChoices;
    }
  | {
      type: "artifactsLoaded";
      load: EzklLoad;
      artifacts: ArtifactUrls;
      source: DraftSource;
    };

// One action variant per MappingChoices key, so `value` must be an option of
// that key: { key: "inputHash", value: "inferenceId" } does not type-check.
export type ChoiceChanged = {
  [K in keyof MappingChoices]: {
    type: "choiceChanged";
    key: K;
    value: MappingChoices[K];
  };
}[keyof MappingChoices];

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
    case "choiceChanged":
      return {
        ...state,
        choices: { ...state.choices, [action.key]: action.value },
      };
    case "choicesReset":
      return { ...state, choices: DEFAULT_MAPPING_CHOICES };
    case "caseLoaded":
      // Everything the case says replaces the draft. The artifacts (vk,
      // settings, SRS) and their source stay: the case was built against them.
      return {
        ...state,
        values: valuesFrom(action.envelope, action.scenario),
        touched: {},
        evidence: {
          backend: action.envelope.backend,
          proof: action.envelope.proof,
        },
        hints: {},
        choices: action.choices,
      };
    case "artifactsLoaded": {
      // New evidence; derived claims replace the old ones. modelId, uri, the
      // scenario (K6) and the mapping choices are kept: they describe where
      // and how the proof is used, not the proof.
      const { claims, evidence } = action.load;
      const missing =
        "Drop network.onnx / network.compiled on Home to compute this";
      return {
        values: {
          ...state.values,
          "model.modelHash": claims.modelHash ?? "",
          "model.circuitHash": claims.circuitHash ?? "",
          "model.vkHash": claims.vkHash,
          "model.proofSystemId": claims.proofSystemId,
          "inference.nonce": claims.nonce,
          "inference.inputCommitment": claims.inputCommitment,
          "inference.output": claims.output,
        },
        touched: {},
        evidence,
        artifacts: action.artifacts,
        source: action.source,
        hints: {
          ...(claims.modelHash ? {} : { "model.modelHash": missing }),
          ...(claims.circuitHash ? {} : { "model.circuitHash": missing }),
        },
        choices: state.choices,
      };
    }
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
    const value = normalize(field.kind, raw);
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
