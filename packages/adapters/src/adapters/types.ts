import type { Address, Hex } from "viem";
import type { Envelope } from "../envelope.ts";
import type { Scenario } from "../scenario.ts";
import type { SpecPin } from "../specs.ts";

// One shape for every standard (decision F3), so the UI can render any of them
// with the same component, and checks feed one issues panel.

export type AdapterCall = {
  /** Which contract the call targets, in words ("ZKML registry"). */
  contract: string;
  to: Address;
  /** Human-readable signature, as written in the spec. */
  signature: string;
  /** Named arguments, values as display strings (bigint -> decimal). */
  args: { name: string; type: string; value: string }[];
  /** ABI-encoded calldata (4-byte selector + arguments). */
  calldata: Hex;
};

export type AdapterRecord = {
  name: string;
  type: string;
  value: string;
  /** How the value is derived, citing the spec rule. */
  derivation: string;
};

export type CheckStatus = "pass" | "fail" | "warn" | "info";

export type AdapterCheck = {
  id: string;
  status: CheckStatus;
  message: string;
  /** Exact text from the pinned spec snapshot this check enforces. */
  specQuote?: string;
};

export type AdapterResult = {
  pin: SpecPin;
  calls: AdapterCall[];
  records: AdapterRecord[];
  checks: AdapterCheck[];
};

/** An adapter is a pure function: same inputs, same output, no side effects. */
export type Adapter = (envelope: Envelope, scenario: Scenario) => AdapterResult;
