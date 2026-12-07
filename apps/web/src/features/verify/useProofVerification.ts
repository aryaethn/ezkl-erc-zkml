import { useState } from "react";
import {
  verifier,
  VerificationCancelled,
  type VerifyRequest,
  type VerifyResult,
} from "./verifierClient";

export type VerificationState =
  | { status: "idle" }
  | { status: "running"; key: string }
  | { status: "done"; key: string; result: VerifyResult }
  | { status: "error"; key: string; message: string };

/**
 * `key` identifies the evidence being verified (proof bytes + instances).
 * A result is only shown while the evidence still has the same key: a result
 * that arrives for evidence that has since changed is a race, and is ignored.
 */
export function useProofVerification(key: string) {
  const [state, setState] = useState<VerificationState>({ status: "idle" });

  /** Verifies, shows the result, and also returns it (the dry run needs it). */
  async function run(
    request: VerifyRequest,
  ): Promise<VerifyResult | undefined> {
    setState({ status: "running", key });
    try {
      const result = await verifier.verify(request);
      // Functional update: compare against the LATEST state, not the one this
      // function closed over when it started.
      setState((current) =>
        current.status === "running" && current.key === key
          ? { status: "done", key, result }
          : current,
      );
      return result;
    } catch (error) {
      if (error instanceof VerificationCancelled) setState({ status: "idle" });
      else
        setState({
          status: "error",
          key,
          message: error instanceof Error ? error.message : String(error),
        });
    }
  }

  // Derived, not stored: state about other evidence counts as "idle".
  const visible: VerificationState =
    state.status !== "idle" && state.key !== key ? { status: "idle" } : state;
  return { state: visible, run, cancel: () => verifier.cancel() };
}
