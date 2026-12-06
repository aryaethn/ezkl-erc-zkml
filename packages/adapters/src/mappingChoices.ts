// The mapping choices that change adapter output (Phase 8, decision M3 C).
// Each key is a "live" mapping issue: picking another option recomputes the
// affected hashes and calldata in every standard. The other mapping issues are
// documented (mappingIssues.ts) but not switchable.

export type MappingChoices = {
  /** ERC-8274 inputHash (issue "input-hash"). */
  inputHash: "inputCommitment" | "ezklInputHash";
  /** ERC-8274 outputHash (issue "output-hash"). */
  outputHash: "keccakOutput" | "keccakPackedOutputs";
  /** ERC-8004 requestHash (issue "request-hash"). */
  requestHash: "requestDocument" | "inferenceId";
};

/** The kit's choices (decisions G1 and H1, 2026-12-06). */
export const DEFAULT_MAPPING_CHOICES: MappingChoices = {
  inputHash: "inputCommitment",
  outputHash: "keccakOutput",
  requestHash: "requestDocument",
};
