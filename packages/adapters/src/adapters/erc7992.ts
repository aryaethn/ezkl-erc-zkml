import {
  encodeFunctionData,
  encodePacked,
  keccak256,
  parseAbi,
  toHex,
  type Hex,
} from "viem";
import {
  encodeOutput,
  encodeProofBlob,
  inputCommitmentOf,
  proofSystemIdFromName,
} from "../erc7992.ts";
import { BN254_FIELD_MODULUS, EZKL_PROOF_SYSTEM_NAME } from "../ezkl.ts";
import { SPEC_PINS } from "../specs.ts";
import type { Adapter, AdapterCheck, ProofVerification } from "./types.ts";

// ABIs as human-readable signatures (decision F4), copied from the spec's
// Solidity interfaces IERCZKMLRegistry and IERCZKMLVerifier.
const registryAbi = parseAbi([
  "function registerModel((bytes32 modelHash, bytes32 circuitHash, bytes32 vkHash, bytes4 proofSystemId, string uri) commitment) returns (uint256 modelId)",
]);
const verifierAbi = parseAbi([
  "function verifyInference(uint256 modelId, bytes32 inputCommitment, bytes output, bytes proof)",
]);

/** Exact sentences from specs/erc-7992.md (a test checks each one is there). */
export const ERC7992_QUOTES = {
  proofSystemId: "`proofSystemId` MUST equal the first four bytes of:",
  revertOnFailure:
    "MUST revert on any failure (invalid proof, mismatched commitments, unsupported proof system, deprecated model, etc.).",
  validateAgainstCommitment:
    "MUST fetch the model `commitment` from the registry and validate the `proof` against it.",
  inputCommitment:
    "Implementations MUST domain-separate and SHOULD include a nonce/salt when single-use or non-deterministic behavior is possible.",
  output: "`output` (`bytes`): ABI-encoded public outputs of the inference.",
  inferenceId:
    "@return inferenceId keccak256(abi.encodePacked(modelId, inputCommitment, output))",
} as const;

export const erc7992Adapter: Adapter = (envelope, scenario, verification) => {
  const { model, inference, proof } = envelope;
  const instances = proof.instances.map(BigInt);
  const proofBlob = encodeProofBlob(proof.bytes, instances, inference.nonce);

  // --- Calls ------------------------------------------------------------------
  const commitment = {
    modelHash: model.modelHash,
    circuitHash: model.circuitHash,
    vkHash: model.vkHash,
    proofSystemId: model.proofSystemId,
    uri: model.uri,
  };
  const calls = [
    {
      contract: "ZKML registry",
      to: scenario.contracts.erc7992Registry,
      signature: "registerModel((bytes32,bytes32,bytes32,bytes4,string))",
      args: Object.entries(commitment).map(([key, value]) => ({
        name: `commitment.${key}`,
        type:
          key === "uri"
            ? "string"
            : key === "proofSystemId"
              ? "bytes4"
              : "bytes32",
        value,
      })),
      calldata: encodeFunctionData({
        abi: registryAbi,
        functionName: "registerModel",
        args: [commitment],
      }),
    },
    {
      contract: "ZKML verifier",
      to: scenario.contracts.erc7992Verifier,
      signature: "verifyInference(uint256,bytes32,bytes,bytes)",
      args: [
        { name: "modelId", type: "uint256", value: model.modelId },
        {
          name: "inputCommitment",
          type: "bytes32",
          value: inference.inputCommitment,
        },
        { name: "output", type: "bytes", value: inference.output },
        { name: "proof", type: "bytes", value: proofBlob },
      ],
      calldata: encodeFunctionData({
        abi: verifierAbi,
        functionName: "verifyInference",
        args: [
          BigInt(model.modelId),
          inference.inputCommitment,
          inference.output,
          proofBlob,
        ],
      }),
    },
  ];

  // --- Records ----------------------------------------------------------------
  const inferenceId = keccak256(
    encodePacked(
      ["uint256", "bytes32", "bytes"],
      [BigInt(model.modelId), inference.inputCommitment, inference.output],
    ),
  );
  const records = [
    {
      name: "inferenceId",
      type: "bytes32",
      value: inferenceId,
      derivation:
        "keccak256(abi.encodePacked(modelId, inputCommitment, output)) (storage extension)",
    },
    {
      name: "proof (blob)",
      type: "bytes",
      value: proofBlob,
      derivation:
        "abi.encode(bytes proof, uint256[] instances, bytes32 nonce) (kit rule D3)",
    },
  ];

  return {
    pin: SPEC_PINS.erc7992,
    calls,
    records,
    checks: checkErc7992Bindings(envelope, instances, verification),
  };
};

/**
 * What a conforming ERC-7992 verifier for EZKL would check BEFORE running the
 * proof itself (reused by the ERC-8274 adapter, which wraps ERC-7992): do the claims match the evidence? Each failure corresponds to
 * a revert the spec requires.
 */
export function checkErc7992Bindings(
  envelope: Parameters<Adapter>[0],
  instances: bigint[],
  verification?: ProofVerification,
): AdapterCheck[] {
  const { model, inference } = envelope;
  const checks: AdapterCheck[] = [];

  const expectedId = proofSystemIdFromName(EZKL_PROOF_SYSTEM_NAME);
  checks.push(
    model.proofSystemId === expectedId
      ? {
          id: "proof-system",
          status: "pass",
          message: `proofSystemId is ${EZKL_PROOF_SYSTEM_NAME}`,
          specQuote: ERC7992_QUOTES.proofSystemId,
        }
      : {
          id: "proof-system",
          status: "fail",
          message: `UnsupportedProofSystem: ${model.proofSystemId} is not ${expectedId} (${EZKL_PROOF_SYSTEM_NAME})`,
          specQuote: ERC7992_QUOTES.proofSystemId,
        },
  );

  const [inputHash, ...outputs] = instances;
  if (inputHash === undefined || outputs.length === 0) {
    checks.push({
      id: "instance-layout",
      status: "fail",
      message: `Expected [input hash, ...outputs], got ${instances.length} instance(s)`,
      specQuote: ERC7992_QUOTES.validateAgainstCommitment,
    });
  } else if (instances.some((felt) => felt >= BN254_FIELD_MODULUS)) {
    checks.push({
      id: "instance-layout",
      status: "fail",
      message: "An instance is not a BN254 field element (>= field modulus)",
      specQuote: ERC7992_QUOTES.validateAgainstCommitment,
    });
  } else {
    const recomputed = inputCommitmentOf(
      toHex(inputHash, { size: 32 }),
      inference.nonce,
    );
    checks.push(
      recomputed === inference.inputCommitment
        ? {
            id: "input-binding",
            status: "pass",
            message:
              "inputCommitment matches the proof's input hash and the nonce",
            specQuote: ERC7992_QUOTES.inputCommitment,
          }
        : {
            id: "input-binding",
            status: "fail",
            message: `InputCommitmentMismatch: the proof's input hash and nonce give ${recomputed}`,
            specQuote: ERC7992_QUOTES.revertOnFailure,
          },
    );

    const expectedOutput: Hex = encodeOutput(outputs);
    checks.push(
      expectedOutput === inference.output
        ? {
            id: "output-binding",
            status: "pass",
            message: "output equals the proof's public outputs, ABI-encoded",
            specQuote: ERC7992_QUOTES.output,
          }
        : {
            id: "output-binding",
            status: "fail",
            message:
              "OutputMismatch: output differs from the proof's public outputs",
            specQuote: ERC7992_QUOTES.revertOnFailure,
          },
    );
  }

  // Phase 6: what only running the verifier can tell.
  if (!verification) {
    checks.push({
      id: "proof-verified",
      status: "info",
      message:
        "Proof not verified yet: press Verify proof (EZKL runs in a Web Worker).",
    });
  } else {
    checks.push(
      verification.vkMatches
        ? {
            id: "model-binding",
            status: "pass",
            message: "The verifying key used hashes to vkHash",
          }
        : {
            id: "model-binding",
            status: "fail",
            message:
              "ModelMismatch: the verifying key used does not hash to vkHash",
            specQuote: ERC7992_QUOTES.revertOnFailure,
          },
      verification.proofValid
        ? {
            id: "proof-verified",
            status: "pass",
            message: "The EZKL verifier accepted the proof",
          }
        : {
            id: "proof-verified",
            status: "fail",
            message: `InvalidProof: ${verification.reason ?? "the EZKL verifier rejected the proof"}`,
            specQuote: ERC7992_QUOTES.revertOnFailure,
          },
    );
  }
  return checks;
}
