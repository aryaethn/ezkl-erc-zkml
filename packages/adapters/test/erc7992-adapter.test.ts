import { decodeFunctionData, encodePacked, keccak256, parseAbi } from "viem";
import { describe, expect, it } from "vitest";
import {
  defaultScenario,
  erc7992Adapter,
  ezklV22TinyLinear,
  type Envelope,
} from "../src/index.ts";

const run = (envelope: Envelope) => erc7992Adapter(envelope, defaultScenario);
const statusOf = (envelope: Envelope, id: string) =>
  run(envelope).checks.find((c) => c.id === id)?.status;
/** A deep copy with one change, so the shared fixture is never mutated. */
const tampered = (change: (e: Envelope) => void) => {
  const copy = structuredClone(ezklV22TinyLinear);
  change(copy);
  return copy;
};

describe("ERC-7992 adapter on the bundled example", () => {
  const result = run(ezklV22TinyLinear);

  it("passes every binding check", () => {
    const decisive = result.checks.filter((c) => c.status !== "info");
    expect(decisive.map((c) => [c.id, c.status])).toEqual([
      ["model-status", "pass"],
      ["proof-system", "pass"],
      ["input-binding", "pass"],
      ["output-binding", "pass"],
    ]);
  });

  it("encodes verifyInference calldata that decodes back to the envelope", () => {
    const call = result.calls.find((c) =>
      c.signature.startsWith("verifyInference"),
    )!;
    const abi = parseAbi([
      "function verifyInference(uint256 modelId, bytes32 inputCommitment, bytes output, bytes proof)",
    ]);
    const { args } = decodeFunctionData({ abi, data: call.calldata });
    expect(args[0]).toBe(1n);
    expect(args[1]).toBe(ezklV22TinyLinear.inference.inputCommitment);
    expect(args[2]).toBe(ezklV22TinyLinear.inference.output);
  });

  it("derives inferenceId exactly as the storage extension specifies", () => {
    const { model, inference } = ezklV22TinyLinear;
    const expected = keccak256(
      encodePacked(
        ["uint256", "bytes32", "bytes"],
        [BigInt(model.modelId), inference.inputCommitment, inference.output],
      ),
    );
    expect(result.records.find((r) => r.name === "inferenceId")?.value).toBe(
      expected,
    );
  });

  it("is pure: same input, same output, input untouched", () => {
    const before = structuredClone(ezklV22TinyLinear);
    expect(run(ezklV22TinyLinear)).toEqual(result);
    expect(ezklV22TinyLinear).toEqual(before);
  });
});

describe("ERC-7992 adapter catches tampered claims", () => {
  it("tampered output -> OutputMismatch", () => {
    const e = tampered(
      (e) =>
        (e.inference.output = e.inference.output.replace(
          /c333$/,
          "c334",
        ) as Envelope["inference"]["output"]),
    );
    expect(statusOf(e, "output-binding")).toBe("fail");
    expect(statusOf(e, "input-binding")).toBe("pass");
  });

  it("different nonce (replayed proof, new claim) -> InputCommitmentMismatch", () => {
    const e = tampered((e) => (e.inference.nonce = `0x${"11".repeat(32)}`));
    expect(statusOf(e, "input-binding")).toBe("fail");
  });

  it("tampered inputCommitment -> InputCommitmentMismatch", () => {
    const e = tampered(
      (e) => (e.inference.inputCommitment = `0x${"00".repeat(32)}`),
    );
    expect(statusOf(e, "input-binding")).toBe("fail");
  });

  it("wrong proofSystemId -> UnsupportedProofSystem", () => {
    const e = tampered((e) => (e.model.proofSystemId = "0x0550d137")); // groth16-bn254-v1
    expect(statusOf(e, "proof-system")).toBe("fail");
  });

  it("missing outputs in the evidence -> layout failure, no crash", () => {
    const e = tampered(
      (e) => (e.proof.instances = e.proof.instances.slice(0, 1)),
    );
    expect(statusOf(e, "instance-layout")).toBe("fail");
  });
});
