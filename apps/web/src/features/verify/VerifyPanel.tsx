import type { VerificationState } from "./useProofVerification";

type VerifyPanelProps = {
  state: VerificationState;
  onVerify: () => void;
  onCancel: () => void;
};

export function VerifyPanel({ state, onVerify, onCancel }: VerifyPanelProps) {
  const running = state.status === "running";
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onVerify}
          disabled={running}
          className="rounded-md bg-accent px-3 py-1 text-sm text-on-accent disabled:opacity-50"
        >
          {state.status === "done" ? "Verify again" : "Verify proof"}
        </button>
        {running && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-line px-3 py-1 text-sm"
          >
            Cancel
          </button>
        )}
      </div>
      {/* One live region for every outcome: screen readers hear each change. */}
      <p role="status" className="flex items-center gap-2 text-sm">
        {running && (
          <>
            {/* animate-spin rotates with `transform`, which the compositor
                thread can animate: smooth even if the main thread is busy. */}
            <span
              aria-hidden
              className="inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
            Verifying in a Web Worker…
          </>
        )}
        {state.status === "done" &&
          (state.result.proofValid && state.result.vkMatches ? (
            <span className="text-pass">
              Verified in {state.result.timings.verifyMs.toFixed(0)} ms
              {state.result.timings.initMs > 0 &&
                ` (+ ${state.result.timings.initMs.toFixed(0)} ms WASM start-up)`}
            </span>
          ) : (
            <span className="text-fail">
              {!state.result.proofValid
                ? `Rejected: ${state.result.reason ?? "invalid proof"}`
                : "Key does not match vkHash"}
            </span>
          ))}
        {state.status === "error" && (
          <span className="text-fail">Could not verify: {state.message}</span>
        )}
      </p>
    </div>
  );
}
