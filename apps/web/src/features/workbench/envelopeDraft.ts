import {
  envelopeSchema,
  ezklV22TinyLinear,
  normalizeHex,
  type Envelope,
} from "@ezkl-erc-zkml/adapters";

// --- Fields: the single source of truth for the editor ------------------------
// The form renders from this list, the draft is keyed by these ids, and each id
// is the envelope path that schema errors report ("model.vkHash").

type FieldKind = "bytes32" | "bytes4" | "bytes" | "uint256" | "text";

export const FIELD_SECTIONS = [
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
] as const satisfies readonly {
  title: string;
  fields: readonly { id: string; label: string; kind: FieldKind }[];
}[];

type Field = (typeof FIELD_SECTIONS)[number]["fields"][number];
export type FieldId = Field["id"];
// The explicit `readonly Field[]` return type helps TypeScript: it cannot infer
// flatMap over three differently-shaped `as const` tuples on its own.
const ALL_FIELDS = FIELD_SECTIONS.flatMap(
  (section): readonly Field[] => section.fields,
);

// --- State --------------------------------------------------------------------

export type DraftState = {
  /** Exactly what is typed in each input: may be half-finished or invalid. */
  values: Record<FieldId, string>;
  /** Fields the user has left at least once; errors show only for these. */
  touched: Partial<Record<FieldId, true>>;
  /** Evidence, not claims: read-only here (Phase 7 replaces it via artifact intake). */
  evidence: Pick<Envelope, "backend" | "proof">;
};

function draftFromEnvelope(envelope: Envelope): DraftState {
  const values = {} as Record<FieldId, string>;
  for (const field of ALL_FIELDS) {
    const [section, key] = field.id.split(".") as [keyof Envelope, string];
    values[field.id] = String(
      (envelope[section] as Record<string, unknown>)[key],
    );
  }
  return {
    values,
    touched: {},
    evidence: { backend: envelope.backend, proof: envelope.proof },
  };
}

export const initialDraft = draftFromEnvelope(ezklV22TinyLinear);

// --- Reducer ------------------------------------------------------------------
// Actions are named as EVENTS (what happened), not commands (what to do).
// The reducer decides what an event means for the state.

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

// --- Parsing: draft -> envelope ------------------------------------------------
// Lenient UI, strict domain: normalize what was typed, then validate with the
// package's schema. The result is DERIVED from the draft, never stored.

export type ParseResult = {
  envelope: Envelope | null;
  errors: Partial<Record<FieldId, string>>;
  errorCount: number;
};

export function parseDraft(draft: DraftState): ParseResult {
  const candidate: Record<string, Record<string, string>> = {
    model: {},
    inference: {},
  };
  for (const field of ALL_FIELDS) {
    const [section, key] = field.id.split(".") as [string, string];
    const raw = draft.values[field.id];
    const isHex =
      field.kind === "bytes32" ||
      field.kind === "bytes4" ||
      field.kind === "bytes";
    candidate[section]![key] = isHex ? normalizeHex(raw) : raw.trim();
  }

  const result = envelopeSchema.safeParse({ ...candidate, ...draft.evidence });
  if (result.success)
    return { envelope: result.data, errors: {}, errorCount: 0 };

  const errors: Partial<Record<FieldId, string>> = {};
  for (const issue of result.error.issues) {
    const id = issue.path.join(".") as FieldId;
    errors[id] ??= issue.message; // keep the first message per field
  }
  // Count FIELDS, not issues: one field can fail more than one check.
  return { envelope: null, errors, errorCount: Object.keys(errors).length };
}
