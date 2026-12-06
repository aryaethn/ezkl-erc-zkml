import type { Address } from "viem";
import { z } from "zod";
import { uint256Decimal } from "./erc7992.ts";

// The scenario: WHERE and HOW an inference is used (decision F5). The envelope
// describes one inference; the scenario holds everything else a call needs.
// Grows with each adapter (4.2-4.4 add agent, task and job fields).

const address = z.custom<Address>(
  (value) => typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value),
  { error: "Must be a 20-byte address (0x + 40 hex digits)" },
);

export const scenarioSchema = z.object({
  /** CAIP-2 chain id, e.g. "eip155:11155111" (Sepolia). Testnets only (product principle 6). */
  chain: z
    .string()
    .regex(
      /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}$/,
      "Must be a CAIP-2 id, e.g. eip155:11155111",
    ),
  contracts: z.object({
    erc7992Registry: address,
    erc7992Verifier: address,
    /** ERC-8274 IProofVerifier wrapping the ERC-7992 verifier (G2). */
    erc8274ProofVerifier: address,
    /** ERC-8274 IAgentVerifier; its address is the digest's instanceId. */
    erc8274AgentVerifier: address,
    /** ERC-8004 Validation Registry. */
    erc8004ValidationRegistry: address,
    /** ERC-8183 Agentic Commerce (job escrow) contract. */
    erc8183Commerce: address,
    /** ERC-8183 evaluator: a contract that verifies via ERC-8274 (IAgentVerifiable). */
    erc8183Evaluator: address,
  }),
  /** ERC-8004 validator: the address that answers with validationResponse. */
  validator: address,
  /** Where the request / response documents are published (H1, H4). */
  requestURI: z.string().min(1, "Required"),
  responseURI: z.string().min(1, "Required"),
  /** The agent's ERC-8004 id (uint256). ERC-8274 uses bytes32(agentId) (G4). */
  agentId: uint256Decimal,
  /** The ERC-8183 job id (uint256). ERC-8274 uses taskId = bytes32(jobId) (G4). */
  jobId: uint256Decimal,
  /** Simulated block.timestamp for the ERC-8274 digest (seconds, uint256). */
  blockTimestamp: uint256Decimal,
  /**
   * ERC-7992 registry state: getModel(modelId) returns `deprecated`. The kit
   * has no chain to read it from, so the scenario says it (V2).
   */
  modelDeprecated: z.boolean(),
});

export type Scenario = z.infer<typeof scenarioSchema>;

// Readable placeholder addresses: the digits say which contract they stand for.
export const defaultScenario: Scenario = {
  chain: "eip155:11155111",
  contracts: {
    erc7992Registry: "0x7992000000000000000000000000000000000001",
    erc7992Verifier: "0x7992000000000000000000000000000000000002",
    erc8274ProofVerifier: "0x8274000000000000000000000000000000000001",
    erc8274AgentVerifier: "0x8274000000000000000000000000000000000002",
    erc8004ValidationRegistry: "0x8004000000000000000000000000000000000001",
    erc8183Commerce: "0x8183000000000000000000000000000000000001",
    erc8183Evaluator: "0x8183000000000000000000000000000000000002",
  },
  validator: "0x8004000000000000000000000000000000000002",
  requestURI: "ipfs://example-validation-request",
  responseURI: "ipfs://example-validation-response",
  agentId: "1",
  jobId: "7",
  blockTimestamp: "1796515200", // 2026-12-06T00:00:00Z
  modelDeprecated: false,
};
