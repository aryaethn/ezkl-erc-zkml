import { keccak256, type Hex } from "viem";
import { z } from "zod";
import { byteLength, bytes32, hexBytes } from "./hex.ts";

// The proof envelope: one backend-neutral record of one inference. Every
// standard's adapter (Phase 4) reads from this object and nothing else.
//
// PROVISIONAL field set (Phase 3.1). How the hashes, modelId, proofSystemId and
// inputCommitment are DERIVED is decided in Phase 3.3; here they are plain
// values that must have the right shape.

export const envelopeSchema = z.object({
  backend: z.object({
    id: z.literal("ezkl"),
    version: z.string().trim().min(1, "Required"),
  }),

  // ERC-7992 ModelCommitment, plus the modelId the registry assigns.
  model: z.object({
    modelId: bytes32,
    modelHash: bytes32,
    circuitHash: bytes32,
    vkHash: bytes32,
    proofSystemId: bytes32,
    uri: z.string().trim().min(1, "Required"),
  }),

  // What was claimed: the committed input (nonce folded in) and the output.
  inference: z.object({
    nonce: bytes32,
    inputCommitment: bytes32,
    output: hexBytes.refine((v) => byteLength(v) > 0, "Output cannot be empty"),
  }),

  // Raw proof bytes, as the backend produced them.
  proof: hexBytes.refine((v) => byteLength(v) > 0, "Proof cannot be empty"),
});

// z.infer derives the TypeScript type from the schema: one source of truth.
export type Envelope = z.infer<typeof envelopeSchema>;

/** Small, display-friendly description of large proof bytes. */
export function summarizeProof(proof: Hex): { bytes: number; keccak256: Hex } {
  return { bytes: byteLength(proof), keccak256: keccak256(proof) };
}
