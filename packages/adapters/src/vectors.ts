import type { Hex } from "viem";
import { ADAPTERS } from "./adapters/index.ts";
import type {
  AdapterOutcome,
  AdapterResult,
  ProofVerification,
} from "./adapters/types.ts";
import type { Envelope } from "./envelope.ts";
import type { MappingChoices } from "./mappingChoices.ts";
import type { Scenario } from "./scenario.ts";
import { SPEC_PINS, type StandardId } from "./specs.ts";

// Conformance vectors (Phase 9). A pack is reusable test data: for each case,
// the inputs (envelope, scenario, mapping choices), the REAL verification
// result, and what all four standards must output. Another implementation
// passes when it produces the same values.
//
// One generator for every runtime (V1): it does not know HOW to verify, it is
// given a function. Node passes the EZKL engine; the browser, its worker.

export const VECTOR_FORMAT = "ezkl-erc-zkml/vectors/v1";

/**
 * Runs the backend verifier on some evidence, checking the verifying key
 * against `vkHash`. Resolves to null when it could not check at all (not the
 * same as a rejection). A THROW stops the whole pack (e.g. Cancel).
 */
export type VerifyEvidence = (
  proof: Envelope["proof"],
  vkHash: Hex,
) => Promise<ProofVerification | null>;

type CaseInput = { envelope: Envelope; scenario: Scenario };

export type VectorCaseDefinition = {
  id: string;
  title: string;
  /** What should happen, in one sentence. */
  description: string;
  /** Derives this case's inputs from a valid base (never mutates it). */
  derive: (base: CaseInput) => CaseInput;
};

/** Flip the last hex digit: the smallest possible change to a value. */
function flipLast<T extends string>(hex: T): T {
  const last = hex.at(-1) === "0" ? "1" : "0";
  return (hex.slice(0, -1) + last) as T;
}

/**
 * A deep copy, so a case can change its envelope without touching the base.
 * (Written out: src/ has no browser or Node types, so no structuredClone.)
 */
const copyEnvelope = (e: Envelope): Envelope => ({
  backend: { ...e.backend },
  model: { ...e.model },
  inference: { ...e.inference },
  proof: { ...e.proof, instances: [...e.proof.instances] },
});

/** A copy of the base with one envelope part replaced. */
const withEnvelope = (
  base: CaseInput,
  change: (envelope: Envelope) => Envelope,
): CaseInput => ({
  envelope: change(copyEnvelope(base.envelope)),
  scenario: base.scenario,
});

export const VECTOR_CASES: readonly VectorCaseDefinition[] = [
  {
    id: "valid",
    title: "Valid inference",
    description: "Everything matches and the proof verifies: all four pass.",
    derive: (base) => base,
  },
  {
    id: "tampered-output",
    title: "Tampered output",
    description:
      "The claimed output differs from the proof's public outputs: OutputMismatch.",
    derive: (base) =>
      withEnvelope(base, (e) => {
        e.inference.output = flipLast(e.inference.output);
        return e;
      }),
  },
  {
    id: "wrong-nonce",
    title: "Wrong nonce",
    description:
      "The nonce no longer matches inputCommitment (e.g. a replay with a new nonce): InputCommitmentMismatch.",
    derive: (base) =>
      withEnvelope(base, (e) => {
        e.inference.nonce = flipLast(e.inference.nonce);
        return e;
      }),
  },
  {
    id: "wrong-vk",
    title: "Wrong verifying key",
    description:
      "The claimed vkHash is not the hash of the verifying key the proof checks against: ModelMismatch.",
    derive: (base) =>
      withEnvelope(base, (e) => {
        e.model.vkHash = flipLast(e.model.vkHash);
        return e;
      }),
  },
  {
    id: "tampered-proof",
    title: "Tampered proof bytes",
    description:
      "One byte of the proof is changed, so the EZKL verifier rejects it: InvalidProof.",
    derive: (base) =>
      withEnvelope(base, (e) => {
        e.proof.bytes = flipLast(e.proof.bytes);
        return e;
      }),
  },
  {
    id: "wrong-proof-system",
    title: "Unsupported proof system",
    description:
      "proofSystemId names no system this verifier supports: UnsupportedProofSystem, so ERC-8274 verify() reverts.",
    derive: (base) =>
      withEnvelope(base, (e) => {
        e.model.proofSystemId = "0x00000000";
        return e;
      }),
  },
  {
    id: "missing-evidence",
    title: "Missing evidence",
    description:
      "The proof carries the input hash but no output instances: it cannot be decoded, so every verification reverts.",
    derive: (base) =>
      withEnvelope(base, (e) => {
        e.proof.instances = e.proof.instances.slice(0, 1);
        return e;
      }),
  },
  {
    id: "deprecated-model",
    title: "Deprecated model",
    description:
      "The registry marks the model deprecated: VerificationRefused_ModelDeprecated, so ERC-8274 verify() reverts.",
    derive: (base) => ({
      envelope: base.envelope,
      scenario: { ...base.scenario, modelDeprecated: true },
    }),
  },
];

// --- The pack ----------------------------------------------------------------

/** What another implementation must reproduce (V5: machine values only). */
export type ExpectedResult = {
  outcome: AdapterOutcome;
  calls: { to: string; signature: string; calldata: Hex }[];
  records: { name: string; type: string; value: string }[];
  checks: { id: string; status: string }[];
};

export type VectorCase = {
  id: string;
  title: string;
  description: string;
  envelope: Envelope;
  scenario: Scenario;
  /** The real verifier's result; null when it could not check at all. */
  verification: { proofValid: boolean; vkMatches: boolean } | null;
  expected: Record<StandardId, ExpectedResult>;
};

export type VectorPack = {
  format: typeof VECTOR_FORMAT;
  /** The spec revisions the expected values follow. */
  pins: Record<StandardId, { commit: string; url: string }>;
  mappingChoices: MappingChoices;
  cases: VectorCase[];
};

/** The machine-comparable part of an adapter's result (V5). */
export function expectedFrom(result: AdapterResult): ExpectedResult {
  return {
    outcome: result.outcome,
    calls: result.calls.map(({ to, signature, calldata }) => ({
      to,
      signature,
      calldata,
    })),
    records: result.records.map(({ name, type, value }) => ({
      name,
      type,
      value,
    })),
    checks: result.checks.map(({ id, status }) => ({ id, status })),
  };
}

export async function buildVectorPack(
  base: CaseInput,
  choices: MappingChoices,
  verify: VerifyEvidence,
  /** Called after each case: lets a UI show "3 of 8". */
  onProgress?: (done: number, total: number) => void,
): Promise<VectorPack> {
  const cases: VectorCase[] = [];
  // One case at a time: the verifier is a single worker / engine.
  for (const definition of VECTOR_CASES) {
    const { envelope, scenario } = definition.derive(base);
    const result = await verify(envelope.proof, envelope.model.vkHash);
    // Only the two booleans: the engine's wording of WHY may differ between
    // builds, and vectors must not depend on wording (V5). null = could not
    // check, so the adapters assume nothing.
    const verification: VectorCase["verification"] = result && {
      proofValid: result.proofValid,
      vkMatches: result.vkMatches,
    };
    const expected = Object.fromEntries(
      Object.entries(ADAPTERS).map(([standard, adapter]) => [
        standard,
        expectedFrom(
          adapter(envelope, scenario, verification ?? undefined, choices),
        ),
      ]),
    ) as Record<StandardId, ExpectedResult>;
    cases.push({
      id: definition.id,
      title: definition.title,
      description: definition.description,
      envelope,
      scenario,
      verification,
      expected,
    });
    onProgress?.(cases.length, VECTOR_CASES.length);
  }

  return {
    format: VECTOR_FORMAT,
    pins: Object.fromEntries(
      Object.entries(SPEC_PINS).map(([standard, pin]) => [
        standard,
        { commit: pin.commit, url: pin.url },
      ]),
    ) as VectorPack["pins"],
    mappingChoices: choices,
    cases,
  };
}

/**
 * The pack as text. Deterministic (no timestamps, fixed key order), so the
 * same inputs give byte-identical files in Node and in the browser, and CI can
 * compare the committed pack with a fresh one.
 */
export const serializeVectorPack = (pack: VectorPack): string =>
  JSON.stringify(pack, null, 2) + "\n";
