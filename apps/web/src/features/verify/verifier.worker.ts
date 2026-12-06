// Runs in a Web Worker: a separate thread, so verification never freezes the
// page (the spike froze it for up to 380 ms). No DOM here, no React.

import { vkMatchesHash } from "@ezkl-erc-zkml/adapters";
import init, { verify } from "@ezkljs/engine/web/ezkl.js";
import type { FromWorker, ToWorker } from "./protocol";

// `self` is the worker's global scope. The app's TypeScript config describes a
// window, not a worker, so we name the two members we use.
const worker = self as unknown as {
  postMessage(message: FromWorker): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

// Started once, when the worker starts (decision W2: one long-lived worker).
// Every request awaits the same promise, so the 9.8 MB WASM compiles once.
const started = performance.now();
const ready = init().then(() => performance.now() - started);
let initReported = false;

// Artifacts are fetched once per URL and kept (the SRS alone is 4 MB).
const cache = new Map<string, Promise<Uint8ClampedArray>>();
function fetchBytes(url: string): Promise<Uint8ClampedArray> {
  let bytes = cache.get(url);
  if (!bytes) {
    bytes = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      return new Uint8ClampedArray(await response.arrayBuffer());
    });
    cache.set(url, bytes);
  }
  return bytes;
}

worker.onmessage = async ({ data: request }) => {
  try {
    const initMs = await ready;
    const [vk, settings, srs] = await Promise.all([
      fetchBytes(request.artifacts.vk),
      fetchBytes(request.artifacts.settings),
      fetchBytes(request.artifacts.srs),
    ]);
    const proof = new Uint8ClampedArray(
      new TextEncoder().encode(JSON.stringify(request.proofJson)),
    );

    const t0 = performance.now();
    let proofValid: boolean;
    let reason: string | undefined;
    try {
      proofValid = verify(proof, vk, settings, srs);
    } catch (error) {
      // The engine REJECTS by throwing "...Verification failed: <why>" (spike
      // finding 3). Any other throw means it could not check at all: like
      // ERC-8274, we keep "rejected" and "could not check" apart.
      if (!message(error).includes("Verification failed")) throw error;
      proofValid = false;
      reason = message(error).replace(/^.*Verification failed: /, "");
    }
    const verifyMs = performance.now() - t0;

    worker.postMessage({
      type: "result",
      id: request.id,
      proofValid,
      vkMatches: vkMatchesHash(new Uint8Array(vk.buffer), request.vkHash),
      reason,
      timings: { initMs: initReported ? 0 : initMs, verifyMs },
    });
    initReported = true;
  } catch (error) {
    worker.postMessage({
      type: "error",
      id: request.id,
      message: message(error),
    });
  }
};
