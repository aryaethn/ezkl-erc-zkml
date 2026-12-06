import { keccak256, type Hex } from "viem";
import { z } from "zod";
import { uint256Decimal } from "./erc7992.ts";
import { byteLength, bytes32, fixedBytes, hexBytes } from "./hex.ts";

// The proof envelope: one backend-neutral record of one inference. Every
// standard's adapter (Phase 4) reads from this object and nothing else.
//
// Two kinds of data:
// - CLAIMS (model.*, inference.*): what goes on-chain in ERC-7992 calls.
// - EVIDENCE (proof.*): what a verifier checks the claims against.
// They are stored separately ON PURPOSE: editing a claim without the evidence
// (e.g. a tampered output) must produce a detectable mismatch, not a silent fix.
// buildEzklEnvelope (ezkl.ts) derives consistent claims from real artifacts.

export const envelopeSchema = z.object({
  backend: z.object({
    id: z.literal("ezkl"),
    version: z.string().trim().min(1, "Required"),
    /** Fixed-point scale of the outputs: value = felt / 2^outputScale. */
    outputScale: z.number().int().min(0).max(64),
  }),

  // ERC-7992 ModelCommitment, plus the modelId the registry assigns.
  model: z.object({
    modelId: uint256Decimal, // uint256, issued by the registry
    modelHash: bytes32,
    circuitHash: bytes32,
    vkHash: bytes32,
    proofSystemId: fixedBytes(4), // bytes4, see proofSystemIdFromName
    uri: z.string().trim().min(1, "Required"),
  }),

  // The claimed inference, in ERC-7992 form.
  inference: z.object({
    nonce: bytes32,
    inputCommitment: bytes32,
    output: hexBytes.refine((v) => byteLength(v) > 0, "Output cannot be empty"),
  }),

  // Evidence: raw proof bytes and its public instances (uint256 decimals,
  // in the backend's order; for EZKL: [input hash, ...outputs]).
  proof: z.object({
    bytes: hexBytes.refine((v) => byteLength(v) > 0, "Proof cannot be empty"),
    instances: z.array(uint256Decimal).min(1, "At least one public instance"),
  }),
});

// z.infer derives the TypeScript type from the schema: one source of truth.
export type Envelope = z.infer<typeof envelopeSchema>;

/** Small, display-friendly description of large proof bytes. */
export function summarizeProof(proof: Hex): { bytes: number; keccak256: Hex } {
  return { bytes: byteLength(proof), keccak256: keccak256(proof) };
}
