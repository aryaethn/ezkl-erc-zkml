// The app depends on the adapters package, not on viem: with pnpm, a package
// only sees the dependencies it declares, so the type comes from there.
import type { Envelope } from "@ezkl-erc-zkml/adapters";

// The message contract between the page (main thread) and the verifier worker
// (decision W1). Both sides import these types; at runtime the messages are
// plain objects copied between threads by postMessage ("structured clone").

/** Where the worker fetches the verification artifacts (it caches them). */
export type ArtifactUrls = { vk: string; settings: string; srs: string };

export type ToWorker = {
  type: "verify";
  /** Matches a reply to its request: several can be in flight. */
  id: number;
  /** EZKL proof.json rebuilt from the envelope's evidence (toEzklProofJson). */
  proofJson: unknown;
  /** The envelope's vkHash, to check the key actually used (ModelMismatch). */
  vkHash: Envelope["model"]["vkHash"];
  artifacts: ArtifactUrls;
};

export type FromWorker =
  | {
      type: "result";
      id: number;
      proofValid: boolean;
      vkMatches: boolean;
      /** The verifier's own words when it rejected. */
      reason?: string;
      /** WASM start-up (first request only, then ~0) and the verify call itself. */
      timings: { initMs: number; verifyMs: number };
    }
  | {
      /** Could not CHECK (e.g. undecodable input): not the same as "rejected". */
      type: "error";
      id: number;
      message: string;
    };
