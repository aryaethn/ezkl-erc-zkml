// Public API of @ezkl-erc-zkml/adapters. Consumers import from here only,
// never from deep paths, so files inside the package can move freely.

export {
  canonicalProofSystemName,
  commitArtifact,
  COMMITMENT_DOMAINS,
  decodeOutput,
  encodeOutput,
  encodeProofBlob,
  INPUT_COMMITMENT_DOMAIN,
  inputCommitmentOf,
  MAX_UINT256,
  proofSystemIdFromName,
  uint256Decimal,
} from "./erc7992.ts";
export {
  BN254_FIELD_MODULUS,
  buildEzklEnvelope,
  decodeEzklOutput,
  EZKL_PROOF_SYSTEM_NAME,
  feltFromLittleEndianHex,
  feltToLittleEndianHex,
  toEzklProofJson,
  vkMatchesHash,
  loadEzklArtifacts,
  type EzklArtifacts,
  type EzklClaim,
  type EzklFiles,
  type EzklLoad,
} from "./ezkl.ts";
export { envelopeSchema, summarizeProof, type Envelope } from "./envelope.ts";
export {
  byteLength,
  bytes32,
  fixedBytes,
  hexBytes,
  isCanonicalHex,
  normalizeHex,
} from "./hex.ts";
export { ezklV22TinyLinear } from "./fixtures/ezklV22TinyLinear.ts";
export {
  erc7992Adapter,
  erc7992OutcomeOf,
  ERC7992_QUOTES,
  ERC7992_VERDICT_ERRORS,
} from "./adapters/erc7992.ts";
export { canonicalJson, type CanonicalValue } from "./canonicalJson.ts";
export {
  ERC8183_QUOTES,
  erc8183Adapter,
  ERC8274_SETTLEMENT_QUOTES,
} from "./adapters/erc8183.ts";
export {
  ERC8004_QUOTES,
  ERC8004_REQUEST_SCHEMA,
  ERC8004_RESPONSE_SCHEMA,
  erc8004Adapter,
  erc8004Values,
} from "./adapters/erc8004.ts";
export {
  ERC8274_PROOF_SYSTEM,
  ERC8274_QUOTES,
  erc8274Adapter,
  erc8274Values,
} from "./adapters/erc8274.ts";
export type {
  Adapter,
  AdapterCall,
  AdapterCheck,
  AdapterOutcome,
  AdapterRecord,
  AdapterResult,
  CheckStatus,
  ProofVerification,
  Revert,
} from "./adapters/types.ts";
export {
  checkVectorPack,
  compareExpected,
  MAX_PACK_BYTES,
  vectorPackSchema,
  type CaseCheck,
  type PackCheck,
  type StandardCheck,
  type ValueDiff,
} from "./packCheck.ts";
export {
  buildVectorPack,
  expectedFrom,
  serializeVectorPack,
  VECTOR_CASES,
  VECTOR_FORMAT,
  type ExpectedResult,
  type VectorCase,
  type VectorCaseDefinition,
  type VectorPack,
  type VerifyEvidence,
} from "./vectors.ts";
export { defaultScenario, scenarioSchema, type Scenario } from "./scenario.ts";
export { SPEC_PINS, type SpecPin, type StandardId } from "./specs.ts";
export { ADAPTERS } from "./adapters/index.ts";
export { diffValues, type Segment, type ValueDiffView } from "./valueDiff.ts";
export {
  DEFAULT_MAPPING_CHOICES,
  mappingChoicesSchema,
  type MappingChoices,
} from "./mappingChoices.ts";
export {
  chosenOptionId,
  MAPPING_ISSUES,
  type IssueKind,
  type IssueOption,
  type IssueQuote,
  type IssueTarget,
  type MappingIssue,
} from "./mappingIssues.ts";
