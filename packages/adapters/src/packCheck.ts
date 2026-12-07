import { z } from "zod";
import { ADAPTERS } from "./adapters/index.ts";
import { envelopeSchema } from "./envelope.ts";
import { hexBytes } from "./hex.ts";
import { mappingChoicesSchema } from "./mappingChoices.ts";
import { scenarioSchema } from "./scenario.ts";
import { SPEC_PINS, type StandardId } from "./specs.ts";
import {
  expectedFrom,
  VECTOR_FORMAT,
  type ExpectedResult,
  type VectorPack,
} from "./vectors.ts";

// Checking someone's vector pack against the kit as it is today (Phase 9.A).
// 1. vectorPackSchema: is the file really a pack? (A4)
// 2. checkVectorPack: re-run the four adapters on every case, with the pack's
//    recorded verification result (A2), and list exactly what differs (A3).

/** Larger files are refused before reading: ours is ~0.5 MB (A4). */
export const MAX_PACK_BYTES = 20 * 1024 * 1024;

const expectedSchema = z.object({
  outcome: z.object({
    pass: z.boolean(),
    value: z.string(),
    revert: z.object({ error: z.string(), data: hexBytes }).optional(),
  }),
  calls: z.array(
    z.object({ to: z.string(), signature: z.string(), calldata: hexBytes }),
  ),
  records: z.array(
    z.object({ name: z.string(), type: z.string(), value: z.string() }),
  ),
  checks: z.array(
    z.object({
      id: z.string(),
      status: z.enum(["pass", "fail", "warn", "info"]),
    }),
  ),
});

const pinRef = z.object({ commit: z.string(), url: z.string() });

/** Strict: every envelope and scenario is checked by the kit's own schemas. */
export const vectorPackSchema = z.object({
  format: z.literal(VECTOR_FORMAT, {
    error: `Not a ${VECTOR_FORMAT} pack (the "format" field)`,
  }),
  pins: z.object({
    erc7992: pinRef,
    erc8274: pinRef,
    erc8004: pinRef,
    erc8183: pinRef,
  }),
  mappingChoices: mappingChoicesSchema,
  cases: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        description: z.string(),
        envelope: envelopeSchema,
        scenario: scenarioSchema,
        verification: z
          .object({ proofValid: z.boolean(), vkMatches: z.boolean() })
          .nullable(),
        expected: z.object({
          erc7992: expectedSchema,
          erc8274: expectedSchema,
          erc8004: expectedSchema,
          erc8183: expectedSchema,
        }),
      }),
    )
    .min(1, "A pack needs at least one case"),
}) satisfies z.ZodType<VectorPack>;

// --- Comparing ---------------------------------------------------------------

/** One value that differs: what it is, what the pack expects, what we got. */
export type ValueDiff = { what: string; expected: string; actual: string };

export type StandardCheck = {
  diffs: ValueDiff[];
  /** Set when the pack was made against another revision of this spec (A5). */
  pinChanged: { pack: string; kit: string } | null;
};

export type CaseCheck = {
  id: string;
  title: string;
  standards: Record<StandardId, StandardCheck>;
  matches: boolean;
};

export type PackCheck = { cases: CaseCheck[]; matching: number };

const NONE = "(none)";

/** Every difference between an expected result and the kit's result. */
export function compareExpected(
  expected: ExpectedResult,
  actual: ExpectedResult,
): ValueDiff[] {
  const diffs: ValueDiff[] = [];
  const add = (what: string, e: string, a: string) => {
    if (e !== a) diffs.push({ what, expected: e, actual: a });
  };

  add("outcome", expected.outcome.value, actual.outcome.value);
  add(
    "outcome passes",
    String(expected.outcome.pass),
    String(actual.outcome.pass),
  );
  add(
    "revert error",
    expected.outcome.revert?.error ?? NONE,
    actual.outcome.revert?.error ?? NONE,
  );
  add(
    "revert data",
    expected.outcome.revert?.data ?? NONE,
    actual.outcome.revert?.data ?? NONE,
  );

  const calls = Math.max(expected.calls.length, actual.calls.length);
  for (let i = 0; i < calls; i++) {
    const e = expected.calls[i];
    const a = actual.calls[i];
    const name = `call ${i + 1} ${(e ?? a)!.signature.split("(")[0]}`;
    if (!e || !a) {
      add(`call ${i + 1}`, e?.signature ?? NONE, a?.signature ?? NONE);
      continue;
    }
    add(`${name}: contract`, e.to, a.to);
    add(`${name}: signature`, e.signature, a.signature);
    add(`${name}: calldata`, e.calldata, a.calldata);
  }

  // Records and checks are matched by name / id, not position.
  const recordNames = [
    ...new Set([...expected.records, ...actual.records].map((r) => r.name)),
  ];
  for (const name of recordNames) {
    const e = expected.records.find((r) => r.name === name);
    const a = actual.records.find((r) => r.name === name);
    add(`record ${name}`, e?.value ?? NONE, a?.value ?? NONE);
  }
  const checkIds = [
    ...new Set([...expected.checks, ...actual.checks].map((c) => c.id)),
  ];
  for (const id of checkIds) {
    const e = expected.checks.find((c) => c.id === id);
    const a = actual.checks.find((c) => c.id === id);
    add(`check ${id}`, e?.status ?? NONE, a?.status ?? NONE);
  }
  return diffs;
}

/**
 * Re-runs the four adapters on every case. Proofs are NOT re-verified: each
 * case's recorded verification result is reused (A2), so this tests the
 * mapping layer and works for any pack, in milliseconds.
 */
export function checkVectorPack(pack: VectorPack): PackCheck {
  const cases = pack.cases.map((vectorCase): CaseCheck => {
    const standards = Object.fromEntries(
      (Object.keys(ADAPTERS) as StandardId[]).map((standard) => {
        const actual = expectedFrom(
          ADAPTERS[standard](
            vectorCase.envelope,
            vectorCase.scenario,
            vectorCase.verification ?? undefined,
            pack.mappingChoices,
          ),
        );
        const packPin = pack.pins[standard].commit;
        const kitPin = SPEC_PINS[standard].commit;
        return [
          standard,
          {
            diffs: compareExpected(vectorCase.expected[standard], actual),
            pinChanged:
              packPin === kitPin ? null : { pack: packPin, kit: kitPin },
          },
        ];
      }),
    ) as Record<StandardId, StandardCheck>;
    return {
      id: vectorCase.id,
      title: vectorCase.title,
      standards,
      matches: Object.values(standards).every((s) => s.diffs.length === 0),
    };
  });
  return { cases, matching: cases.filter((c) => c.matches).length };
}
