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
  type EzklArtifacts,
  type EzklClaim,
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
export { erc7992Adapter, ERC7992_QUOTES } from "./adapters/erc7992.ts";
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
  AdapterRecord,
  AdapterResult,
  CheckStatus,
} from "./adapters/types.ts";
export { defaultScenario, scenarioSchema, type Scenario } from "./scenario.ts";
export { SPEC_PINS, type SpecPin, type StandardId } from "./specs.ts";
