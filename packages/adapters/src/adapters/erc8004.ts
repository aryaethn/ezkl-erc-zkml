import {
  encodeFunctionData,
  keccak256,
  parseAbi,
  stringToHex,
  type Hex,
} from "viem";
import { canonicalJson } from "../canonicalJson.ts";
import type { Envelope } from "../envelope.ts";
import {
  DEFAULT_MAPPING_CHOICES,
  type MappingChoices,
} from "../mappingChoices.ts";
import type { Scenario } from "../scenario.ts";
import { SPEC_PINS } from "../specs.ts";
import { erc7992Adapter } from "./erc7992.ts";
import { ERC8274_PROOF_SYSTEM, erc8274Values } from "./erc8274.ts";
import type { Adapter, ProofVerification } from "./types.ts";

// ERC-8004 Validation Registry (decisions H1-H4, 2026-12-06):
//   H1 request document: everything ERC-7992 verifyInference needs, with
//      inferenceId inside it; requestHash = keccak256(canonical JSON)
//   H2 response: 100 = verified, 0 = not
//   H3 tag = "zk/ezkl" (same vocabulary as ERC-8274 proofSystem())
//   H4 response document carries the checks and the ERC-8274
//      verificationDigest; responseHash = keccak256(canonical JSON)

const registryAbi = parseAbi([
  "function validationRequest(address validatorAddress, uint256 agentId, string requestURI, bytes32 requestHash)",
  "function validationResponse(bytes32 requestHash, uint8 response, string responseURI, bytes32 responseHash, string tag)",
]);

export const ERC8004_REQUEST_SCHEMA = "ezkl-erc-zkml/validation-request/v1";
export const ERC8004_RESPONSE_SCHEMA = "ezkl-erc-zkml/validation-response/v1";

/** Exact text from specs/erc-8004.md (a test checks each one is there). */
export const ERC8004_QUOTES = {
  requestURI:
    "The *requestURI* points to off-chain data containing all information needed for the validator to validate, including inputs and outputs needed for the verification.",
  requestHash:
    "The *requestHash* is a commitment to this data (`keccak256` of the request payload) and identifies the request.",
  response:
    "The *response* is a value between 0 and 100, which can be used as binary (0 for failed, 100 for passed) or with intermediate values for validations with a spectrum of outcomes.",
  tag: "*tag* allows for custom categorization or additional data.",
  agentId:
    "*agentId*: The ERC-721 tokenId assigned incrementally by the registry",
  requestCaller:
    "This function MUST be called by the owner or operator of *agentId*.",
  responseCaller:
    "This function MUST be called by the *validatorAddress* specified in the original request.",
} as const;

const hashDocument = (json: string) => keccak256(stringToHex(json));

/** The request and response documents and their hashes. */
export function erc8004Values(
  envelope: Envelope,
  scenario: Scenario,
  verification?: ProofVerification,
  choices: MappingChoices = DEFAULT_MAPPING_CHOICES,
) {
  const erc7992 = erc7992Adapter(envelope, scenario, verification);
  const erc8274 = erc8274Values(envelope, scenario, verification, choices);
  const record = (name: string) =>
    erc7992.records.find((r) => r.name === name)!.value;

  // H1: everything a validator needs to re-run ERC-7992 verifyInference.
  const requestDocument = canonicalJson({
    schema: ERC8004_REQUEST_SCHEMA,
    chain: scenario.chain,
    agentId: scenario.agentId,
    erc7992: {
      verifier: scenario.contracts.erc7992Verifier,
      modelId: envelope.model.modelId,
      inputCommitment: envelope.inference.inputCommitment,
      output: envelope.inference.output,
      proof: record("proof (blob)"),
      inferenceId: record("inferenceId"),
    },
  });
  // Live mapping issue "request-hash" (Phase 8).
  const requestHash =
    choices.requestHash === "requestDocument"
      ? hashDocument(requestDocument)
      : (record("inferenceId") as Hex);

  // H2 + H4: the verdict, the checks behind it, and the ERC-8274 event it matches.
  const response = erc8274.expectedValid ? 100 : 0;
  const responseDocument = canonicalJson({
    schema: ERC8004_RESPONSE_SCHEMA,
    requestHash,
    response: String(response),
    checks: erc8274.bindings.map((c) => ({
      id: c.id,
      status: c.status,
      message: c.message,
    })),
    // A completed ERC-8274 verification carries its digest; a reverted one
    // has none, so the document says what it reverted with instead.
    erc8274: erc8274.verificationDigest
      ? {
          agentVerifier: scenario.contracts.erc8274AgentVerifier,
          valid: erc8274.expectedValid,
          verificationDigest: erc8274.verificationDigest,
        }
      : {
          agentVerifier: scenario.contracts.erc8274AgentVerifier,
          reverted: erc8274.revert!.error,
        },
  });
  const responseHash = hashDocument(responseDocument);

  return {
    verified: erc8274.verified,
    requestDocument,
    requestHash,
    requestHashDerivation:
      choices.requestHash === "requestDocument"
        ? "keccak256(request document) (H1)"
        : "= ERC-7992 inferenceId (alternative: the document is NOT committed)",
    response,
    erc8274Outcome: erc8274.outcome,
    responseDocument,
    responseHash,
    tag: ERC8274_PROOF_SYSTEM,
  };
}

export const erc8004Adapter: Adapter = (
  envelope,
  scenario,
  verification,
  choices,
) => {
  const v = erc8004Values(envelope, scenario, verification, choices);
  const registry = scenario.contracts.erc8004ValidationRegistry;

  const calls = [
    {
      contract: "Validation Registry (called by the agent's owner)",
      to: registry,
      signature: "validationRequest(address,uint256,string,bytes32)",
      args: [
        {
          name: "validatorAddress",
          type: "address",
          value: scenario.validator,
        },
        { name: "agentId", type: "uint256", value: scenario.agentId },
        { name: "requestURI", type: "string", value: scenario.requestURI },
        { name: "requestHash", type: "bytes32", value: v.requestHash },
      ],
      calldata: encodeFunctionData({
        abi: registryAbi,
        functionName: "validationRequest",
        args: [
          scenario.validator,
          BigInt(scenario.agentId),
          scenario.requestURI,
          v.requestHash,
        ],
      }),
    },
    {
      contract: "Validation Registry (called by the validator)",
      to: registry,
      signature: "validationResponse(bytes32,uint8,string,bytes32,string)",
      args: [
        { name: "requestHash", type: "bytes32", value: v.requestHash },
        { name: "response", type: "uint8", value: String(v.response) },
        { name: "responseURI", type: "string", value: scenario.responseURI },
        { name: "responseHash", type: "bytes32", value: v.responseHash },
        { name: "tag", type: "string", value: v.tag },
      ],
      calldata: encodeFunctionData({
        abi: registryAbi,
        functionName: "validationResponse",
        args: [
          v.requestHash,
          v.response,
          scenario.responseURI,
          v.responseHash,
          v.tag,
        ],
      }),
    },
  ];

  const records = [
    {
      name: "request document",
      type: "json",
      value: v.requestDocument,
      derivation: `${ERC8004_REQUEST_SCHEMA}, canonical JSON (H1)`,
    },
    {
      name: "requestHash",
      type: "bytes32",
      value: v.requestHash,
      derivation: v.requestHashDerivation,
    },
    {
      name: "response document",
      type: "json",
      value: v.responseDocument,
      derivation: `${ERC8004_RESPONSE_SCHEMA}, canonical JSON (H4)`,
    },
    {
      name: "responseHash",
      type: "bytes32",
      value: v.responseHash,
      derivation: "keccak256(response document) (H4)",
    },
  ];

  const checks = [
    {
      id: "validation-verdict",
      status: v.response === 100 ? ("pass" as const) : ("fail" as const),
      message: `Expected response = ${v.response} (binary, H2; ${v.erc8274Outcome === "reverts" ? "ERC-8274 verify() reverted, so the validator cannot confirm the inference" : v.verified ? "proof verified" : "proof not verified yet"})`,
      specQuote: ERC8004_QUOTES.response,
    },
  ];

  return {
    pin: SPEC_PINS.erc8004,
    calls,
    records,
    checks,
    outcome: { pass: v.response === 100, value: String(v.response) },
  };
};
