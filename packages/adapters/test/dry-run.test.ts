import { readFileSync } from "node:fs";
import type { Hex } from "viem";
import { describe, expect, it } from "vitest";
import { allMatch, dryRun } from "../src/dryRun.ts";
import type { VectorPack } from "../src/index.ts";
import { VECTOR_PACK_FILE } from "../scripts/make-vectors.ts";

const halo2Bytecode = readFileSync(
  new URL(
    "../../../examples/tiny-linear/artifacts/verifier.bin",
    import.meta.url,
  ),
  "utf8",
).trim() as Hex;
const pack = JSON.parse(readFileSync(VECTOR_PACK_FILE, "utf8")) as VectorPack;

// Every vector case: the adapters' predictions must be what the reference
// contracts actually do, call by call (revert data and digests included).
describe.each(pack.cases.map((c) => [c.id, c] as const))(
  "dry run: %s",
  (_id, c) => {
    it("every executed call matches its prediction", async () => {
      const run = await dryRun({
        envelope: c.envelope,
        scenario: c.scenario,
        verification: c.verification ?? { proofValid: false, vkMatches: true },
        halo2Bytecode,
      });
      for (const standard of [
        "erc7992",
        "erc8274",
        "erc8004",
        "erc8183",
      ] as const) {
        const s = run[standard];
        expect(s.status, standard).toBe("ran");
        if (s.status !== "ran") continue;
        for (const call of s.calls)
          expect(
            call.difference,
            `${standard} ${call.signature}`,
          ).toBeUndefined();
      }
      expect(allMatch(run)).toBe(true);
    });
  },
);

describe("dry run details", () => {
  const valid = pack.cases.find((c) => c.id === "valid")!;

  it("the on-chain verificationDigest equals the adapter's", async () => {
    const run = await dryRun({
      envelope: valid.envelope,
      scenario: valid.scenario,
      verification: { proofValid: true, vkMatches: true },
      halo2Bytecode,
    });
    const s = run.erc8274;
    if (s.status !== "ran") throw new Error("not run");
    const executed = s.calls[0]!.execution;
    expect(executed.kind).toBe("success");
    const digest = valid.expected.erc8274.records.find(
      (r) => r.name === "verificationDigest",
    )!.value;
    expect(
      executed.kind === "success" && executed.returns?.verificationDigest,
    ).toBe(digest);
  });

  it("a wrong prediction is caught: a valid proof claimed as invalid differs", async () => {
    // Tell the adapters the proof is invalid while the chain checks the real,
    // valid proof: ERC-7992 must then differ (success vs predicted InvalidProof).
    const run = await dryRun({
      envelope: valid.envelope,
      scenario: valid.scenario,
      verification: { proofValid: false, vkMatches: true },
      halo2Bytecode,
    });
    const s = run.erc7992;
    if (s.status !== "ran") throw new Error("not run");
    expect(s.calls[1]!.matches).toBe(false);
    expect(s.calls[1]!.difference).toMatch(/succeeded, predicted a revert/);
    expect(allMatch(run)).toBe(false);
  });

  it("ERC-8183's full settlement records the adapter's digest as the reason", async () => {
    const run = await dryRun({
      envelope: valid.envelope,
      scenario: valid.scenario,
      verification: { proofValid: true, vkMatches: true },
      halo2Bytecode,
    });
    const s = run.erc8183;
    if (s.status !== "ran") throw new Error("not run");
    const settle = s.calls.find((c) => c.signature.startsWith("settle"))!;
    const digest = valid.expected.erc8274.records.find(
      (r) => r.name === "verificationDigest",
    )!.value;
    expect(
      settle.execution.kind === "success" && settle.execution.returns?.reason,
    ).toBe(digest);
    expect(s.calls.map((c) => c.matches)).not.toContain(false);
  });

  it("an invalid proof: settle refuses the presentation with the invalid digest", async () => {
    const tampered = pack.cases.find((c) => c.id === "tampered-output")!;
    const run = await dryRun({
      envelope: tampered.envelope,
      scenario: tampered.scenario,
      verification: tampered.verification!,
      halo2Bytecode,
    });
    const s = run.erc8183;
    if (s.status !== "ran") throw new Error("not run");
    const settle = s.calls.find((c) => c.signature.startsWith("settle"))!;
    expect(settle.execution.kind).toBe("revert");
    expect(settle.matches).toBe(true);
    // No complete call for a refused presentation: only submit, then settle.
    expect(s.calls.map((c) => c.signature)).toEqual([
      "submit(uint256,bytes32,bytes)",
      "settle(uint256,bytes32,bytes32,bytes32,bytes)",
    ]);
  });

  it("non-default mapping choices are not simulated for ERC-8274 (F6)", async () => {
    const run = await dryRun({
      envelope: valid.envelope,
      scenario: valid.scenario,
      verification: { proofValid: true, vkMatches: true },
      halo2Bytecode,
      choices: {
        inputHash: "ezklInputHash",
        outputHash: "keccakOutput",
        requestHash: "requestDocument",
      },
    });
    expect(run.erc8274.status).toBe("not-simulated");
    expect(run.erc7992.status).toBe("ran");
  });
});
