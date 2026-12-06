import {
  decodeAbiParameters,
  encodeAbiParameters,
  encodePacked,
  keccak256,
  slice,
  type Hex,
} from "viem";
import { z } from "zod";

// Rules taken directly from the ERC-7992 text (Draft, ethereum/ERCs master,
// read 2026-12-06). Each one cites the part of the spec it implements.

export const MAX_UINT256 = 2n ** 256n - 1n;

/**
 * `modelId` is a uint256 issued by the registry ("Terminology & IDs").
 * Stored as a canonical decimal STRING so envelopes stay plain JSON
 * (JSON.stringify cannot serialize bigint); converted to bigint for ABI encoding.
 */
export const uint256Decimal = z
  .string()
  .regex(
    /^(0|[1-9][0-9]*)$/,
    "Must be a whole decimal number, without leading zeros",
  )
  // Zod runs this even when the regex above FAILED (failed checks don't stop
  // later ones), so guard: BigInt("1.5") would throw instead of returning false.
  .refine(
    (value) => !/^[0-9]+$/.test(value) || BigInt(value) <= MAX_UINT256,
    "Larger than the uint256 maximum",
  );

/**
 * "<canonical-proof-system-name-and-version> is a lowercase, hyphen-separated
 * string, e.g. groth16-bn254-v1" ("Terminology & IDs").
 */
export const canonicalProofSystemName = z
  .string()
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Must be lowercase words joined by single hyphens, e.g. groth16-bn254-v1",
  );

/**
 * "proofSystemId MUST equal the first four bytes of
 *  bytes4(keccak256(abi.encodePacked(<canonical-proof-system-name-and-version>)))"
 */
export function proofSystemIdFromName(name: string): Hex {
  return slice(keccak256(encodePacked(["string"], [name])), 0, 4);
}

// --- Kit conventions on top of ERC-7992 (decided 2026-12-06) ------------------

/**
 * D2: commitment hashes are domain-separated, as ERC-7992's Security section
 * recommends ("use distinct prefixes, e.g. ZKML_MODEL_V1"):
 *   keccak256(abi.encodePacked(domain, keccak256(artifactBytes)))
 */
export const COMMITMENT_DOMAINS = {
  model: "ZKML_MODEL_V1", // weights + architecture (the ONNX file)
  circuit: "ZKML_CIRCUIT_V1", // compiled circuit
  vk: "ZKML_VK_V1", // verifying key
} as const;

export function commitArtifact(
  domain: (typeof COMMITMENT_DOMAINS)[keyof typeof COMMITMENT_DOMAINS],
  artifact: Uint8Array,
): Hex {
  return keccak256(
    encodePacked(["string", "bytes32"], [domain, keccak256(artifact)]),
  );
}

/**
 * D3: inputCommitment = keccak256(abi.encode("ZKML_INPUT_V1", inputHash, nonce))
 * inputHash is the proof's public hash of the input, so a verifier can
 * recompute this from the proof's public values plus the nonce.
 */
export const INPUT_COMMITMENT_DOMAIN = "ZKML_INPUT_V1";

export function inputCommitmentOf(inputHash: Hex, nonce: Hex): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "bytes32" }, { type: "bytes32" }],
      [INPUT_COMMITMENT_DOMAIN, inputHash, nonce],
    ),
  );
}

/** D4: output = abi.encode(uint256[] outputs), the proof's output field elements. */
export function encodeOutput(outputs: readonly bigint[]): Hex {
  return encodeAbiParameters([{ type: "uint256[]" }], [outputs]);
}

/** Inverse of encodeOutput; null if the bytes are not a valid uint256[] encoding. */
export function decodeOutput(output: Hex): readonly bigint[] | null {
  try {
    return decodeAbiParameters([{ type: "uint256[]" }], output)[0];
  } catch {
    return null;
  }
}

/**
 * D3: the opaque ERC-7992 `proof` argument carries everything the verifier
 * needs to check the bindings: abi.encode(bytes proof, uint256[] instances, bytes32 nonce).
 */
export function encodeProofBlob(
  proof: Hex,
  instances: readonly bigint[],
  nonce: Hex,
): Hex {
  return encodeAbiParameters(
    [{ type: "bytes" }, { type: "uint256[]" }, { type: "bytes32" }],
    [proof, instances, nonce],
  );
}
