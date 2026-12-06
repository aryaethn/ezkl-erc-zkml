import {
  encodeErrorResult,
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
import type {
  Adapter,
  AdapterCheck,
  AdapterOutcome,
  ProofVerification,
  Revert,
} from "./types.ts";

// ABIs as human-readable signatures (decision F4), copied from the spec's
// Solidity interfaces IERCZKMLRegistry and IERCZKMLVerifier.
const registryAbi = parseAbi([
  "function registerModel((bytes32 modelHash, bytes32 circuitHash, bytes32 vkHash, bytes4 proofSystemId, string uri) commitment) returns (uint256 modelId)",
]);
const verifierAbi = parseAbi([
  "function verifyInference(uint256 modelId, bytes32 inputCommitment, bytes output, bytes proof)",
]);

// The verifier's errors, as IERCZKMLVerifier declares them. A deprecated model
// uses the interface's VerificationRefused_ModelDeprecated, not the registry's
// ModelDeprecated that the reference implementation reverts with (V3).
const verifierErrorsAbi = parseAbi([
  "error InvalidProof()",
  "error ModelMismatch()",
  "error InputCommitmentMismatch()",
  "error OutputMismatch()",
  "error UnsupportedProofSystem(bytes4 proofSystemId)",
  "error VerificationRefused_ModelDeprecated(uint256 modelId)",
]);
type VerifierError = (typeof verifierErrorsAbi)[number]["name"];

function revertWith(
  error: VerifierError,
  args: readonly unknown[] = [],
): Revert {
  return {
    error: `${error}(${args.map(String).join(", ")})`,
    data: encodeErrorResult({
      abi: verifierErrorsAbi,
      errorName: error,
      args: args as never,
    }),
  };
}

/**
 * The errors that are a VERDICT about the proof ("this inference is not
 * proven"). ERC-8274's bridge turns these into false; every other revert
 * (unsupported proof system, deprecated model, undecodable proof) means
 * "could not verify" and is re-raised (decision G2).
 */
export const ERC7992_VERDICT_ERRORS: ReadonlySet<string> =
  new Set<VerifierError>([
    "InvalidProof",
    "ModelMismatch",
    "InputCommitmentMismatch",
    "OutputMismatch",
  ]);

/** The first failing check decides the revert, as the contract stops there. */
export function erc7992OutcomeOf(
  checks: readonly AdapterCheck[],
): AdapterOutcome {
  const failed = checks.find((check) => check.status === "fail");
  return failed
    ? { pass: false, value: "reverts", revert: failed.revert }
    : { pass: true, value: "accepted" };
}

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
  deprecatedError:
    "error VerificationRefused_ModelDeprecated(uint256 modelId);",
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

  const checks = checkErc7992Bindings(
    envelope,
    instances,
    verification,
    scenario.modelDeprecated,
  );
  return {
    pin: SPEC_PINS.erc7992,
    calls,
    records,
    checks,
    outcome: erc7992OutcomeOf(checks),
  };
};

/** The proof blob does not decode as [input hash, ...outputs]: no error data. */
const DECODE_FAILURE: Revert = {
  error: "(proof does not decode; no error data)",
  data: "0x",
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
  modelDeprecated = false,
): AdapterCheck[] {
  const { model, inference } = envelope;
  const checks: AdapterCheck[] = [];

  // Checked first, as the reference implementation does (V2, V3).
  checks.push(
    modelDeprecated
      ? {
          id: "model-status",
          status: "fail",
          message: `VerificationRefused_ModelDeprecated: the registry marks model ${model.modelId} deprecated`,
          specQuote: ERC7992_QUOTES.deprecatedError,
          revert: revertWith("VerificationRefused_ModelDeprecated", [
            BigInt(model.modelId),
          ]),
        }
      : {
          id: "model-status",
          status: "pass",
          message: "The model is not deprecated",
        },
  );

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
          revert: revertWith("UnsupportedProofSystem", [model.proofSystemId]),
        },
  );

  const [inputHash, ...outputs] = instances;
  if (inputHash === undefined || outputs.length === 0) {
    checks.push({
      id: "instance-layout",
      status: "fail",
      message: `Expected [input hash, ...outputs], got ${instances.length} instance(s)`,
      specQuote: ERC7992_QUOTES.validateAgainstCommitment,
      revert: DECODE_FAILURE,
    });
  } else if (instances.some((felt) => felt >= BN254_FIELD_MODULUS)) {
    checks.push({
      id: "instance-layout",
      status: "fail",
      message: "An instance is not a BN254 field element (>= field modulus)",
      specQuote: ERC7992_QUOTES.validateAgainstCommitment,
      revert: DECODE_FAILURE,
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
            revert: revertWith("InputCommitmentMismatch"),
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
            revert: revertWith("OutputMismatch"),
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
            revert: revertWith("ModelMismatch"),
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
            revert: revertWith("InvalidProof"),
          },
    );
  }
  return checks;
}
