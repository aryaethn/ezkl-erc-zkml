// The app depends on the adapters package, not on viem: with pnpm, a package
// only sees the dependencies it declares, so the type comes from there.
import type {
  Envelope,
  MappingChoices,
  ProofVerification,
  Scenario,
} from "@ezkl-erc-zkml/adapters";
import type { DryRun } from "@ezkl-erc-zkml/adapters/dry-run";

// The message contract between the page (main thread) and the verifier worker
// (decision W1). Both sides import these types; at runtime the messages are
// plain objects copied between threads by postMessage ("structured clone").

/** Where the worker fetches the verification artifacts (it caches them). */
export type ArtifactUrls = {
  vk: string;
  settings: string;
  srs: string;
  /** The compiled Solidity verifier (step E): optional, for the EVM check. */
  verifier?: string;
};

// A union of message kinds, told apart by `type` (a "discriminated union"):
// inside `switch (message.type)`, TypeScript knows which fields exist.
export type ToWorker =
  | {
      /** EZKL's WASM verifier (Phase 6). */
      type: "verify";
      /** Matches a reply to its request: several can be in flight. */
      id: number;
      /** EZKL proof.json rebuilt from the envelope's evidence (toEzklProofJson). */
      proofJson: unknown;
      /** The envelope's vkHash, to check the key actually used (ModelMismatch). */
      vkHash: Envelope["model"]["vkHash"];
      artifacts: ArtifactUrls;
    }
  | {
      /** EZKL's Solidity verifier, run in an in-memory EVM (step E, E3). */
      type: "evm-verify";
      id: number;
      proof: Envelope["proof"];
      /** URL of the compiled verifier: hex, or Foundry / solc JSON. */
      verifierUrl: string;
    }
  | {
      /** Every standard's calls against reference contracts (step F, F5). */
      type: "dry-run";
      id: number;
      envelope: Envelope;
      scenario: Scenario;
      choices: MappingChoices;
      /** The real verification result the predictions are made with. */
      verification: ProofVerification;
      verifierUrl: string;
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
      type: "evm-result";
      id: number;
      /** verifyProof returned true. */
      accepted: boolean;
      /** The call reverted (EZKL's verifier reverts on an invalid proof). */
      reverted: boolean;
      /** bigint survives postMessage: the structured clone copies it. */
      gasUsed: bigint;
      /** Runtime size of the deployed verifier, vs the 24,576-byte limit. */
      codeSize: number;
      timings: { verifyMs: number };
    }
  | {
      type: "dry-run-result";
      id: number;
      run: DryRun;
      timings: { ms: number };
    }
  | {
      /** Could not CHECK (e.g. undecodable input): not the same as "rejected". */
      type: "error";
      id: number;
      message: string;
    };
