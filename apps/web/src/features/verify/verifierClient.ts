import type { FromWorker, ToWorker } from "./protocol";

export type VerifyResult = Extract<FromWorker, { type: "result" }>;
export type VerifyRequest = Omit<ToWorker, "type" | "id">;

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
    { resolve: (r: VerifyResult) => void; reject: (e: Error) => void }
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
      if (data.type === "result") waiting.resolve(data);
      else waiting.reject(new Error(data.message));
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

  verify(request: VerifyRequest): Promise<VerifyResult> {
    this.worker ??= this.start(); // one long-lived worker (decision W2)
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({
        type: "verify",
        id,
        ...request,
      } satisfies ToWorker);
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
