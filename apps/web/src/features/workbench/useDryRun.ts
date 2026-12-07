import type { DryRun } from "@ezkl-erc-zkml/adapters/dry-run";
import { useState } from "react";
import {
  verifier,
  VerificationCancelled,
  type DryRunRequest,
} from "../verify/verifierClient";

export type DryRunState =
  | { status: "idle" }
  | { status: "running"; key: string }
  | { status: "done"; key: string; run: DryRun; ms: number }
  | { status: "error"; key: string; message: string };

/**
 * The dry run (step F), the same way as useProofVerification: `key` names the
 * inputs, and a result is only shown while the inputs are still the same.
 * Edit any field and the old dry run disappears instead of misleading.
 */
export function useDryRun(key: string) {
  const [state, setState] = useState<DryRunState>({ status: "idle" });

  async function run(request: DryRunRequest) {
    setState({ status: "running", key });
    try {
      const result = await verifier.dryRun(request);
      setState((current) =>
        current.status === "running" && current.key === key
          ? { status: "done", key, run: result.run, ms: result.timings.ms }
          : current,
      );
    } catch (error) {
      setState(
        error instanceof VerificationCancelled
          ? { status: "idle" }
          : {
              status: "error",
              key,
              message: error instanceof Error ? error.message : String(error),
            },
      );
    }
  }

  const visible: DryRunState =
    state.status !== "idle" && state.key !== key ? { status: "idle" } : state;
  return { state: visible, run };
}
