// @ezkl-erc-zkml/adapters/node: the Node-only part of the package (B6).
// src/ stays free of Node and browser APIs; everything that reads files or
// runs EZKL's Node engine lives here, shared by the CLI and the scripts.

export {
  EZKL_FILE_NAMES,
  EzklFileError,
  readEzklFiles,
  resolveEzklPaths,
  type EzklRole,
} from "./files.ts";
export {
  EXAMPLE_ARTIFACTS,
  nodeVerifier,
  type VerifierFiles,
} from "./verifier.ts";
