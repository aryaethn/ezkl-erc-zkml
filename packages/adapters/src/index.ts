// Public API of @ezkl-erc-zkml/adapters. Consumers import from here only,
// never from deep paths, so files inside the package can move freely.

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
