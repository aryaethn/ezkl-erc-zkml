import {
  encodeAbiParameters,
  encodeFunctionData,
  encodePacked,
  keccak256,
  parseAbi,
  stringToHex,
  toHex,
  type Hex,
} from "viem";
import { encodeProofBlob } from "../erc7992.ts";
import type { Envelope } from "../envelope.ts";
import type { Scenario } from "../scenario.ts";
import { SPEC_PINS } from "../specs.ts";
import { checkErc7992Bindings } from "./erc7992.ts";
import type { Adapter, AdapterCheck, ProofVerification } from "./types.ts";

// ERC-8274 wraps the ERC-7992 verifier (decisions G1-G4, 2026-12-06):
//   IProofVerifier  = a bridge contract that calls ERC-7992 verifyInference
//   IAgentVerifier  = the application layer that calls the bridge
//
// The bridge's verify(inputHash, outputHash, metadata, proof):
//   1. decodes metadata = (address erc7992Verifier, uint256 modelId)
//   2. decodes proof    = (bytes output, bytes erc7992Proof)
//   3. requires keccak256(output) == outputHash
//   4. calls verifyInference(modelId, inputHash, output, erc7992Proof):
//      success -> true; ERC-7992 verdict errors (InvalidProof, ModelMismatch,
//      InputCommitmentMismatch, OutputMismatch) -> false; any other revert is
//      re-raised, as ERC-8274's reference implementation does.

const proofVerifierAbi = parseAbi([
  "function verify(bytes32 inputHash, bytes32 outputHash, bytes metadata, bytes proof) returns (bool)",
]);
const agentVerifierAbi = parseAbi([
  "function verify(bytes32 taskId, bytes32 agentId, bytes32 inputHash, bytes32 outputHash, bytes proof) returns (bool valid, bytes32 verificationDigest)",
]);

/** G3: the backend whose trust assumptions apply (ERC-8274's own example). */
export const ERC8274_PROOF_SYSTEM = "zk/ezkl";

/** Exact text from specs/erc-8274.md (a test checks each one is there). */
export const ERC8274_QUOTES = {
  inputHash:
    "**`inputHash`** — commitment to the model input. The hash scheme is backend-specific and MUST be documented by each implementation.",
  outputHash:
    "**`outputHash`** — commitment to the model output. The hash scheme is backend-specific and MUST be documented by each implementation.",
  verdict:
    "When verification completes, `IProofVerifier.verify()` returns `true` for a valid proof and `false` for an invalid proof. If verification cannot be completed, for example because the proof or metadata cannot be decoded, the call reverts.",
  proofProfile:
    "SHOULD equal keccak256(abi.encode(proofSystem(), deploymentSalt))",
  zkSalt: "a ZK verifier MAY use a circuit verifying-key commitment",
  agentProofProfile:
    "For a verification attempt using a single inner verifier, `IAgentVerifier` MUST derive `agentProofProfile` from the concrete inner verifier configuration selected for that attempt:",
  uintIds: "Callers SHOULD encode uint256 IDs as bytes32",
  instanceId: "On Ethereum: `abi.encodePacked(address(this))`.",
  chainId:
    "encoding of its Chain Agnostic Improvement Proposal 2 (CAIP-2) identifier",
} as const;

/** uint256 decimal string -> bytes32 (G4: same id, same number, across standards). */
const uintToBytes32 = (value: string): Hex =>
  toHex(BigInt(value), { size: 32 });

/**
 * Every ERC-8274 value derived from the envelope and scenario.
 * `expectedValid` assumes the proof itself is cryptographically valid
 * (checked in Phase 6); it is false whenever a binding check fails.
 */
export function erc8274Values(
  envelope: Envelope,
  scenario: Scenario,
  verification?: ProofVerification,
) {
  const { model, inference, proof } = envelope;
  const bindings = checkErc7992Bindings(
    envelope,
    proof.instances.map(BigInt),
    verification,
  );
  const expectedValid = bindings.every((check) => check.status !== "fail");

  const inputHash = inference.inputCommitment; // G1
  const outputHash = keccak256(inference.output); // G1
  const metadata = encodeAbiParameters(
    [{ type: "address" }, { type: "uint256" }],
    [scenario.contracts.erc7992Verifier, BigInt(model.modelId)],
  ); // G2
  const erc7992Proof = encodeProofBlob(
    proof.bytes,
    proof.instances.map(BigInt),
    inference.nonce,
  );
  const proofArg = encodeAbiParameters(
    [{ type: "bytes" }, { type: "bytes" }],
    [inference.output, erc7992Proof],
  ); // G2

  const proofProfile = keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "bytes32" }],
      [ERC8274_PROOF_SYSTEM, model.vkHash],
    ),
  ); // G2: deploymentSalt = vkHash
  const agentProofProfile = keccak256(
    encodeAbiParameters(
      [{ type: "address" }, { type: "bytes32" }, { type: "bytes32" }],
      [
        scenario.contracts.erc8274ProofVerifier,
        proofProfile,
        keccak256(metadata),
      ],
    ),
  );

  const taskId = uintToBytes32(scenario.jobId); // G4
  const agentId = uintToBytes32(scenario.agentId); // G4
  const instanceId = encodePacked(
    ["address"],
    [scenario.contracts.erc8274AgentVerifier],
  );
  const chainId = stringToHex(scenario.chain); // UTF-8 bytes of the CAIP-2 id

  const digestFor = (valid: boolean) =>
    keccak256(
      encodeAbiParameters(
        [
          { type: "bytes32" }, // taskId
          { type: "bytes32" }, // agentId
          { type: "bytes32" }, // inputHash
          { type: "bytes32" }, // outputHash
          { type: "bool" }, // valid
          { type: "bytes32" }, // agentProofProfile
          { type: "uint256" }, // block.timestamp
          { type: "bytes" }, // instanceId
          { type: "bytes" }, // chainId
        ],
        [
          taskId,
          agentId,
          inputHash,
          outputHash,
          valid,
          agentProofProfile,
          BigInt(scenario.blockTimestamp),
          instanceId,
          chainId,
        ],
      ),
    );

  return {
    bindings,
    expectedValid,
    verified: verification !== undefined,
    inputHash,
    outputHash,
    metadata,
    proof: proofArg,
    proofProfile,
    agentProofProfile,
    taskId,
    agentId,
    instanceId,
    chainId,
    verificationDigest: digestFor(expectedValid),
    digestFor,
  };
}

export const erc8274Adapter: Adapter = (envelope, scenario, verification) => {
  const v = erc8274Values(envelope, scenario, verification);

  const calls = [
    {
      contract: "IAgentVerifier (application layer)",
      to: scenario.contracts.erc8274AgentVerifier,
      signature: "verify(bytes32,bytes32,bytes32,bytes32,bytes)",
      args: [
        { name: "taskId", type: "bytes32", value: v.taskId },
        { name: "agentId", type: "bytes32", value: v.agentId },
        { name: "inputHash", type: "bytes32", value: v.inputHash },
        { name: "outputHash", type: "bytes32", value: v.outputHash },
        { name: "proof", type: "bytes", value: v.proof },
      ],
      calldata: encodeFunctionData({
        abi: agentVerifierAbi,
        functionName: "verify",
        args: [v.taskId, v.agentId, v.inputHash, v.outputHash, v.proof],
      }),
    },
    {
      contract:
        "IProofVerifier (ERC-7992 bridge, called by the agent verifier)",
      to: scenario.contracts.erc8274ProofVerifier,
      signature: "verify(bytes32,bytes32,bytes,bytes)",
      args: [
        { name: "inputHash", type: "bytes32", value: v.inputHash },
        { name: "outputHash", type: "bytes32", value: v.outputHash },
        { name: "metadata", type: "bytes", value: v.metadata },
        { name: "proof", type: "bytes", value: v.proof },
      ],
      calldata: encodeFunctionData({
        abi: proofVerifierAbi,
        functionName: "verify",
        args: [v.inputHash, v.outputHash, v.metadata, v.proof],
      }),
    },
  ];

  const records = [
    {
      name: "inputHash",
      type: "bytes32",
      value: v.inputHash,
      derivation: "= ERC-7992 inputCommitment (G1)",
    },
    {
      name: "outputHash",
      type: "bytes32",
      value: v.outputHash,
      derivation: "keccak256(ERC-7992 output) (G1)",
    },
    {
      name: "metadata",
      type: "bytes",
      value: v.metadata,
      derivation: "abi.encode(address erc7992Verifier, uint256 modelId) (G2)",
    },
    {
      name: "proofSystem()",
      type: "string",
      value: ERC8274_PROOF_SYSTEM,
      derivation: "G3",
    },
    {
      name: "proofProfile()",
      type: "bytes32",
      value: v.proofProfile,
      derivation: "keccak256(abi.encode(proofSystem(), vkHash)) (G2)",
    },
    {
      name: "agentProofProfile",
      type: "bytes32",
      value: v.agentProofProfile,
      derivation:
        "keccak256(abi.encode(proofVerifier, proofProfile, keccak256(metadata)))",
    },
    {
      name: "verificationDigest",
      type: "bytes32",
      value: v.verificationDigest,
      derivation: `keccak256(abi.encode(taskId, agentId, inputHash, outputHash, valid=${v.expectedValid}, agentProofProfile, timestamp, instanceId, chainId))`,
    },
  ];

  const checks: AdapterCheck[] = [
    {
      id: "expected-verdict",
      status: v.expectedValid ? "pass" : "fail",
      message: v.expectedValid
        ? `Expected verify() result: valid = true (${v.verified ? "bindings hold, proof verified" : "bindings hold; proof not verified yet"})`
        : `Expected verify() result: valid = false (ERC-7992 binding failed: ${v.bindings
            .filter((c) => c.status === "fail")
            .map((c) => c.id)
            .join(", ")})`,
      specQuote: ERC8274_QUOTES.verdict,
    },
    {
      id: "output-carried-in-proof",
      status: "info",
      message:
        "Lossy mapping: verify() receives only outputHash, but ERC-7992 needs the full output, so the output travels inside proof (G2).",
      specQuote: ERC8274_QUOTES.outputHash,
    },
    {
      id: "chain-encoding",
      status: scenario.chain.startsWith("eip155:") ? "pass" : "warn",
      message: scenario.chain.startsWith("eip155:")
        ? `chainId = UTF-8 bytes of "${scenario.chain}"`
        : `"${scenario.chain}" is not an EVM chain; the reference digest assumes eip155`,
      specQuote: ERC8274_QUOTES.chainId,
    },
  ];

  return { pin: SPEC_PINS.erc8274, calls, records, checks };
};
