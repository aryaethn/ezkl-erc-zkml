import { z } from "zod";
import type { Address } from "viem";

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
  }),
});

export type Scenario = z.infer<typeof scenarioSchema>;

// Readable placeholder addresses: the digits say which contract they stand for.
export const defaultScenario: Scenario = {
  chain: "eip155:11155111",
  contracts: {
    erc7992Registry: "0x7992000000000000000000000000000000000001",
    erc7992Verifier: "0x7992000000000000000000000000000000000002",
  },
};
