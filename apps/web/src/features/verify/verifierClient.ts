import type { FromWorker, ToWorker } from "./protocol";

export type VerifyResult = Extract<FromWorker, { type: "result" }>;
export type EvmVerifyResult = Extract<FromWorker, { type: "evm-result" }>;
export type DryRunResult = Extract<FromWorker, { type: "dry-run-result" }>;
/** What the caller gives: the message without the two fields the client adds. */
type RequestOf<T extends ToWorker["type"]> = Omit<
  Extract<ToWorker, { type: T }>,
  "type" | "id"
>;
export type VerifyRequest = RequestOf<"verify">;
export type EvmVerifyRequest = RequestOf<"evm-verify">;
export type DryRunRequest = RequestOf<"dry-run">;
type Reply = Exclude<FromWorker, { type: "error" }>;

/** Omit for each member of a union separately (plain Omit merges them). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/** Thrown to waiting callers when verification is cancelled. */
export class VerificationCancelled extends Error {
  constructor() {
    super("Verification cancelled");
  }
}

// Turns worker messages back into ordinary promises: verify() returns a
// promise, and the matching reply (same id) resolves or rejects it.
class VerifierClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (r: Reply) => void; reject: (e: Error) => void }
  >();

  private start(): Worker {
    // Vite sees `new URL(..., import.meta.url)` and bundles the worker file.
    const worker = new Worker(
      new URL("./verifier.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (worker !== this.worker) return; // a stopped worker's late message
      const waiting = this.pending.get(data.id);
      if (!waiting) return; // cancelled meanwhile
      this.pending.delete(data.id);
      if (data.type === "error") waiting.reject(new Error(data.message));
      else waiting.resolve(data);
    };
    worker.onerror = (event) => {
      // Ignore errors from a worker we already stopped. (WebKit fires one when a
      // worker is terminated while still loading; without this check it failed
      // the NEW worker's requests. Found by the WebKit end-to-end test.)
      if (worker !== this.worker) return;
      // The worker itself crashed (e.g. failed to load): fail everyone waiting.
      this.failAll(
        new Error(event.message || "Verifier worker failed to start"),
      );
      this.worker = null;
    };
    return worker;
  }

  /** EZKL's WASM verifier. */
  verify(request: VerifyRequest): Promise<VerifyResult> {
    return this.send({ type: "verify", ...request }) as Promise<VerifyResult>;
  }

  /** EZKL's Solidity verifier in an in-memory EVM (step E). */
  evmVerify(request: EvmVerifyRequest): Promise<EvmVerifyResult> {
    return this.send({
      type: "evm-verify",
      ...request,
    }) as Promise<EvmVerifyResult>;
  }

  /** The four standards' calls against reference contracts (step F). */
  dryRun(request: DryRunRequest): Promise<DryRunResult> {
    return this.send({ type: "dry-run", ...request }) as Promise<DryRunResult>;
  }

  /** Posts a message with a fresh id; the reply with that id settles it. */
  private send(message: DistributiveOmit<ToWorker, "id">): Promise<Reply> {
    this.worker ??= this.start(); // one long-lived worker (decision W2)
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({ ...message, id } as ToWorker);
    });
  }

  /**
   * A WASM call cannot be interrupted halfway, so cancelling means stopping
   * the whole worker. The next verify() starts a fresh one (and reloads WASM).
   */
  cancel(): void {
    const worker = this.worker;
    this.worker = null; // first, so the stopped worker's handlers see it is stale
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    }
    this.failAll(new VerificationCancelled());
  }

  private failAll(error: Error): void {
    for (const waiting of this.pending.values()) waiting.reject(error);
    this.pending.clear();
  }
}

/** One client, and so one worker, for the whole page. */
export const verifier = new VerifierClient();
