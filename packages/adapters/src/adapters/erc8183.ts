import { encodeFunctionData, parseAbi } from "viem";
import { SPEC_PINS } from "../specs.ts";
import { erc7992Adapter } from "./erc7992.ts";
import { erc8274Values } from "./erc8274.ts";
import type { Adapter, AdapterCall, AdapterCheck } from "./types.ts";

// ERC-8183 Agentic Commerce (decisions I1-I3, 2026-12-06):
//   I1 deliverable = ERC-7992 inferenceId (the inference IS the work)
//   I2 complete(reason = ERC-8274 verificationDigest), as 8274's reference
//      ProofEvaluator does; ERC-8004's response document holds the same digest
//   I3 invalid proof -> no reject: the presentation is refused and the job
//      stays Submitted until expiry (8274 reference behaviour)

const commerceAbi = parseAbi([
  "function submit(uint256 jobId, bytes32 deliverable, bytes optParams)",
  "function complete(uint256 jobId, bytes32 reason, bytes optParams)",
]);

/** Exact text from the pinned snapshots (a test checks each one is there). */
export const ERC8183_QUOTES = {
  deliverable:
    "`deliverable` (`bytes32`) is a reference to submitted work (e.g. hash of off-chain deliverable, IPFS CID, attestation commitment).",
  reason: "`reason` MAY be `bytes32(0)` or an attestation hash (OPTIONAL).",
  jobIdType: "function fund(uint256 jobId, uint256 expectedBudget) external",
  evaluatorContract:
    "MAY be a **smart contract** that performs arbitrary checks",
} as const;
export const ERC8274_SETTLEMENT_QUOTES = {
  digestAsReason:
    "On `true` it passes `verificationDigest` as the `reason` argument to ERC-8183's `complete`.",
  refuseOnFalse:
    "on `false` it refuses that presentation and leaves the job open",
  rejectIfProviderOnly:
    "Passing `verificationDigest` as the `bytes32 reason` argument to `complete` (or to `reject`, where `settle()` is restricted to the job's provider) gives observers a domain-bound commitment they can independently verify.",
} as const;

export const erc8183Adapter: Adapter = (
  envelope,
  scenario,
  verification,
  choices,
) => {
  const inferenceId = erc7992Adapter(
    envelope,
    scenario,
    verification,
  ).records.find((r) => r.name === "inferenceId")!.value as `0x${string}`;
  const erc8274 = erc8274Values(envelope, scenario, verification, choices);
  const jobId = BigInt(scenario.jobId);
  const commerce = scenario.contracts.erc8183Commerce;

  const calls: AdapterCall[] = [
    {
      contract: "Agentic Commerce (called by the provider)",
      to: commerce,
      signature: "submit(uint256,bytes32,bytes)",
      args: [
        { name: "jobId", type: "uint256", value: scenario.jobId },
        { name: "deliverable", type: "bytes32", value: inferenceId },
        { name: "optParams", type: "bytes", value: "0x" },
      ],
      calldata: encodeFunctionData({
        abi: commerceAbi,
        functionName: "submit",
        args: [jobId, inferenceId, "0x"],
      }),
    },
  ];
  if (erc8274.expectedValid) {
    calls.push({
      contract: `Agentic Commerce (called by the evaluator ${scenario.contracts.erc8183Evaluator})`,
      to: commerce,
      signature: "complete(uint256,bytes32,bytes)",
      args: [
        { name: "jobId", type: "uint256", value: scenario.jobId },
        { name: "reason", type: "bytes32", value: erc8274.verificationDigest! },
        { name: "optParams", type: "bytes", value: "0x" },
      ],
      calldata: encodeFunctionData({
        abi: commerceAbi,
        functionName: "complete",
        args: [jobId, erc8274.verificationDigest!, "0x"],
      }),
    });
  }

  const records = [
    {
      name: "deliverable",
      type: "bytes32",
      value: inferenceId,
      derivation: "= ERC-7992 inferenceId (I1)",
    },
    // Only a completed job has a reason (I2).
    ...(erc8274.expectedValid
      ? [
          {
            name: "reason",
            type: "bytes32",
            value: erc8274.verificationDigest!,
            derivation:
              "= ERC-8274 verificationDigest (I2), also in the ERC-8004 response document",
          },
        ]
      : []),
    {
      name: "job outcome",
      type: "state",
      value: erc8274.expectedValid
        ? "Completed"
        : "Submitted (until expiry, then refunded)",
      derivation: "I3",
    },
  ];

  const checks: AdapterCheck[] = [
    erc8274.expectedValid
      ? {
          id: "settlement",
          status: "pass",
          message:
            "Evaluator completes the job with the ERC-8274 digest as reason",
          specQuote: ERC8274_SETTLEMENT_QUOTES.digestAsReason,
        }
      : {
          id: "settlement",
          status: "fail",
          message:
            erc8274.outcome === "reverts"
              ? `settle() reverts (${erc8274.revert!.error}): no complete, no reject; the job stays Submitted until it expires`
              : "Presentation refused: no complete, no reject; the job stays Submitted until it expires",
          specQuote: ERC8274_SETTLEMENT_QUOTES.refuseOnFalse,
        },
  ];

  return {
    pin: SPEC_PINS.erc8183,
    calls,
    records,
    checks,
    outcome: erc8274.expectedValid
      ? { pass: true, value: "completed" }
      : { pass: false, value: "refused" },
  };
};
