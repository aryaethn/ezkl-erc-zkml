import {
  decodeAbiParameters,
  decodeFunctionData,
  encodeAbiParameters,
  keccak256,
  parseAbi,
  stringToHex,
} from "viem";
import { describe, expect, it } from "vitest";
import {
  defaultScenario,
  encodeProofBlob,
  erc8274Adapter,
  erc8274Values,
  ezklV22TinyLinear,
  type Envelope,
} from "../src/index.ts";

const e = ezklV22TinyLinear;
const s = defaultScenario;
const v = erc8274Values(e, s);

describe("ERC-8274 mapping (G1-G4)", () => {
  it("G1: inputHash is the ERC-7992 inputCommitment, outputHash is keccak256(output)", () => {
    expect(v.inputHash).toBe(e.inference.inputCommitment);
    expect(v.outputHash).toBe(keccak256(e.inference.output));
  });

  it("G2: metadata decodes to (ERC-7992 verifier, modelId)", () => {
    const [verifier, modelId] = decodeAbiParameters(
      [{ type: "address" }, { type: "uint256" }],
      v.metadata,
    );
    expect(verifier).toBe(s.contracts.erc7992Verifier);
    expect(modelId).toBe(1n);
  });

  it("G2: proof decodes to (output, ERC-7992 proof blob), and output matches outputHash", () => {
    const [output, blob] = decodeAbiParameters(
      [{ type: "bytes" }, { type: "bytes" }],
      v.proof,
    );
    expect(output).toBe(e.inference.output);
    expect(keccak256(output)).toBe(v.outputHash);
    expect(blob).toBe(
      encodeProofBlob(
        e.proof.bytes,
        e.proof.instances.map(BigInt),
        e.inference.nonce,
      ),
    );
  });

  it("G4: ids are the same numbers as bytes32", () => {
    expect(BigInt(v.taskId)).toBe(7n);
    expect(BigInt(v.agentId)).toBe(1n);
  });

  it("derives agentProofProfile and the digest exactly as the spec writes them", () => {
    const profile = keccak256(
      encodeAbiParameters(
        [{ type: "address" }, { type: "bytes32" }, { type: "bytes32" }],
        [
          s.contracts.erc8274ProofVerifier,
          v.proofProfile,
          keccak256(v.metadata),
        ],
      ),
    );
    expect(v.agentProofProfile).toBe(profile);
    const digest = keccak256(
      encodeAbiParameters(
        [
          { type: "bytes32" },
          { type: "bytes32" },
          { type: "bytes32" },
          { type: "bytes32" },
          { type: "bool" },
          { type: "bytes32" },
          { type: "uint256" },
          { type: "bytes" },
          { type: "bytes" },
        ],
        [
          v.taskId,
          v.agentId,
          v.inputHash,
          v.outputHash,
          true,
          profile,
          1796515200n,
          s.contracts.erc8274AgentVerifier,
          stringToHex("eip155:11155111"),
        ],
      ),
    );
    expect(v.verificationDigest).toBe(digest);
  });

  it("IAgentVerifier.verify calldata decodes back to the values", () => {
    const call = erc8274Adapter(e, s).calls[0]!;
    const abi = parseAbi([
      "function verify(bytes32 taskId, bytes32 agentId, bytes32 inputHash, bytes32 outputHash, bytes proof) returns (bool valid, bytes32 verificationDigest)",
    ]);
    expect(decodeFunctionData({ abi, data: call.calldata }).args).toEqual([
      v.taskId,
      v.agentId,
      v.inputHash,
      v.outputHash,
      v.proof,
    ]);
  });
});

describe("ERC-8274 verdict follows the ERC-7992 bindings", () => {
  it("valid example -> expected valid = true", () => {
    expect(v.expectedValid).toBe(true);
    expect(
      erc8274Adapter(e, s).checks.find((c) => c.id === "expected-verdict")
        ?.status,
    ).toBe("pass");
  });

  it("tampered output -> expected valid = false, and a different digest", () => {
    const bad: Envelope = structuredClone(e);
    bad.inference.output = e.inference.output.replace(
      /c333$/,
      "c334",
    ) as Envelope["inference"]["output"];
    const badValues = erc8274Values(bad, s);
    expect(badValues.expectedValid).toBe(false);
    expect(badValues.verificationDigest).toBe(badValues.digestFor(false));
    expect(badValues.verificationDigest).not.toBe(v.verificationDigest);
  });

  it("a different chain or deployment changes the digest (no cross-chain reuse)", () => {
    expect(
      erc8274Values(e, { ...s, chain: "eip155:1" }).verificationDigest,
    ).not.toBe(v.verificationDigest);
    const other = {
      ...s,
      contracts: {
        ...s.contracts,
        erc8274AgentVerifier:
          "0x8274000000000000000000000000000000000003" as const,
      },
    };
    expect(erc8274Values(e, other).verificationDigest).not.toBe(
      v.verificationDigest,
    );
  });
});
