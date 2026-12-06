import { hexToBytes, toHex, type Hex } from "viem";
import { z } from "zod";
import {
  commitArtifact,
  COMMITMENT_DOMAINS,
  decodeOutput,
  encodeOutput,
  inputCommitmentOf,
  proofSystemIdFromName,
} from "./erc7992.ts";
import { envelopeSchema, type Envelope } from "./envelope.ts";

// Everything EZKL-specific lives in this file. Other backends would get their
// own file producing the same Envelope.

/**
 * D1: canonical ERC-7992 proof-system name for EZKL proofs. "v1" versions the
 * on-chain proof + instance encoding, NOT the EZKL release (the spike showed
 * v22 -> v23 changed only the off-chain JSON).
 */
export const EZKL_PROOF_SYSTEM_NAME = "ezkl-halo2-kzg-bn254-v1";

/** BN254 scalar field modulus: every EZKL public value is a number below this. */
export const BN254_FIELD_MODULUS =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

/** EZKL writes field elements as 32-byte LITTLE-endian hex (no 0x). */
export function feltFromLittleEndianHex(hex: string): bigint {
  if (!/^[0-9a-f]{64}$/.test(hex))
    throw new Error(`Not a 32-byte little-endian felt: ${hex}`);
  const bigEndian = hex.match(/../g)!.reverse().join("");
  return BigInt(`0x${bigEndian}`);
}

/** Field element -> signed integer (EZKL encodes negatives as p - |x|). */
function feltToSigned(felt: bigint): bigint {
  return felt > BN254_FIELD_MODULUS / 2n ? felt - BN254_FIELD_MODULUS : felt;
}

/**
 * Human-readable outputs from the ABI-encoded `output`: fixed-point values
 * divided by 2^scale (EZKL quantizes floats). null if `output` doesn't decode.
 */
export function decodeEzklOutput(output: Hex, scale: number): number[] | null {
  const felts = decodeOutput(output);
  return felts
    ? felts.map((felt) => Number(feltToSigned(felt)) / 2 ** scale)
    : null;
}

// --- Parsing EZKL's files (only the fields we use) ----------------------------

const ezklProofFile = z.object({
  hex_proof: z.string().regex(/^0x([0-9a-f]{2})+$/),
  instances: z
    .array(z.array(z.string()))
    .length(1, "Expected one instance column"),
  version: z.string(),
});

const ezklSettingsFile = z.object({
  run_args: z.object({
    input_visibility: z.object(
      { Hashed: z.object({ hash_is_public: z.literal(true) }) },
      {
        error:
          'Input must use "hashed" visibility so the proof binds the input (D3)',
      },
    ),
    output_visibility: z.literal("Public", { error: "Outputs must be public" }),
  }),
  model_instance_shapes: z.array(z.array(z.number().int().positive())),
  model_output_scales: z.array(z.number().int()).min(1),
});

export type EzklArtifacts = {
  onnx: Uint8Array;
  compiledCircuit: Uint8Array;
  vk: Uint8Array;
  /** Parsed settings.json and proof.json (JSON.parse is the caller's job). */
  settings: unknown;
  proof: unknown;
};

export type EzklClaim = {
  /** uint256 decimal string, issued by the registry. */
  modelId: string;
  uri: string;
  /** bytes32; must be fresh per inference when replays matter. */
  nonce: Hex;
};

/**
 * Builds an envelope from EZKL artifacts with the kit's rules (D1-D4).
 * Throws with a readable message if the artifacts don't fit those rules.
 */
export function buildEzklEnvelope(
  artifacts: EzklArtifacts,
  claim: EzklClaim,
): Envelope {
  const settings = ezklSettingsFile.parse(artifacts.settings);
  const proof = ezklProofFile.parse(artifacts.proof);

  // Instance layout with hashed input: [input hash, ...outputs].
  const instances = proof.instances[0]!.map(feltFromLittleEndianHex);
  const outputCount = settings.model_instance_shapes
    .map((shape) => shape.reduce((a, b) => a * b, 1))
    .reduce((a, b) => a + b, 0);
  if (instances.length !== outputCount + 1) {
    throw new Error(
      `Expected 1 input hash + ${outputCount} outputs, got ${instances.length} instances`,
    );
  }
  const inputHash = toHex(instances[0]!, { size: 32 });
  const outputs = instances.slice(1);

  return envelopeSchema.parse({
    backend: {
      id: "ezkl",
      version: proof.version,
      outputScale: settings.model_output_scales[0],
    },
    model: {
      modelId: claim.modelId,
      modelHash: commitArtifact(COMMITMENT_DOMAINS.model, artifacts.onnx),
      circuitHash: commitArtifact(
        COMMITMENT_DOMAINS.circuit,
        artifacts.compiledCircuit,
      ),
      vkHash: commitArtifact(COMMITMENT_DOMAINS.vk, artifacts.vk),
      proofSystemId: proofSystemIdFromName(EZKL_PROOF_SYSTEM_NAME),
      uri: claim.uri,
    },
    inference: {
      nonce: claim.nonce,
      inputCommitment: inputCommitmentOf(inputHash, claim.nonce),
      output: encodeOutput(outputs),
    },
    proof: {
      bytes: proof.hex_proof,
      instances: instances.map((felt) => felt.toString()),
    },
  });
}

// --- Phase 6: handing the envelope's evidence to EZKL's verifier --------------

/** Inverse of feltFromLittleEndianHex: field element -> 32-byte little-endian hex. */
export function feltToLittleEndianHex(felt: bigint): string {
  if (felt < 0n || felt >= 2n ** 256n)
    throw new Error(`Not a 32-byte value: ${felt}`);
  return felt.toString(16).padStart(64, "0").match(/../g)!.reverse().join("");
}

/**
 * Rebuilds the proof.json EZKL's verifier reads, FROM THE ENVELOPE'S EVIDENCE,
 * so a verdict is always about this envelope, not about some file on disk.
 * These four fields are the minimum the v22 engine accepts (tested 2026-12-06).
 */
export function toEzklProofJson(proof: Envelope["proof"]) {
  return {
    instances: [
      proof.instances.map((value) => feltToLittleEndianHex(BigInt(value))),
    ],
    proof: Array.from(hexToBytes(proof.bytes)),
    transcript_type: "EVM",
    commitment: "KZG",
  };
}

/** ModelMismatch check: does this verifying key hash (rule D2) to vkHash? */
export function vkMatchesHash(vk: Uint8Array, vkHash: Hex): boolean {
  return commitArtifact(COMMITMENT_DOMAINS.vk, vk) === vkHash;
}
