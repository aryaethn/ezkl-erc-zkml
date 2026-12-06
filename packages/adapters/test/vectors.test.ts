import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  serializeVectorPack,
  VECTOR_CASES,
  type VectorPack,
} from "../src/index.ts";
import { makeExamplePack, VECTOR_PACK_FILE } from "../scripts/make-vectors.ts";

// The committed pack is what other implementations test against, so it must
// always equal what the adapters produce today (decision V1).
describe("vector pack for the bundled example", async () => {
  const pack = await makeExamplePack();

  it("the committed file is up to date (else run make-vectors and review the diff)", () => {
    expect(readFileSync(VECTOR_PACK_FILE, "utf8")).toBe(
      serializeVectorPack(pack),
    );
  });

  it("is deterministic: building twice gives the same bytes", async () => {
    expect(serializeVectorPack(await makeExamplePack())).toBe(
      serializeVectorPack(pack),
    );
  });

  const byId = (id: string) => pack.cases.find((c) => c.id === id)!;
  const outcomes = (c: VectorPack["cases"][number]) => [
    c.expected.erc7992.outcome.revert?.error ??
      c.expected.erc7992.outcome.value,
    c.expected.erc8274.outcome.value,
    c.expected.erc8004.outcome.value,
    c.expected.erc8183.outcome.value,
  ];

  // Each case must fail for exactly the reason it was built for.
  it.each([
    ["valid", ["accepted", "valid", "100", "completed"]],
    ["tampered-output", ["OutputMismatch()", "invalid", "0", "refused"]],
    ["wrong-nonce", ["InputCommitmentMismatch()", "invalid", "0", "refused"]],
    ["wrong-vk", ["ModelMismatch()", "invalid", "0", "refused"]],
    ["tampered-proof", ["InvalidProof()", "invalid", "0", "refused"]],
    [
      "wrong-proof-system",
      ["UnsupportedProofSystem(0x00000000)", "reverts", "0", "refused"],
    ],
    [
      "missing-evidence",
      ["(proof does not decode; no error data)", "reverts", "0", "refused"],
    ],
    [
      "deprecated-model",
      ["VerificationRefused_ModelDeprecated(1)", "reverts", "0", "refused"],
    ],
  ])("%s", (id, expected) => {
    expect(outcomes(byId(id))).toEqual(expected);
  });

  it("covers every defined case, in order", () => {
    expect(pack.cases.map((c) => c.id)).toEqual(VECTOR_CASES.map((c) => c.id));
  });

  it("a reverted ERC-8274 verification has no digest anywhere", () => {
    const c = byId("deprecated-model");
    expect(c.expected.erc8274.records.map((r) => r.name)).not.toContain(
      "verificationDigest",
    );
    expect(c.expected.erc8183.records.map((r) => r.name)).not.toContain(
      "reason",
    );
  });
});
