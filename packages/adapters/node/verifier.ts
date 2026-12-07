// EZKL verification in Node, for the vector script and tests. Same rules as
// the browser worker (apps/web/src/features/verify/verifier.worker.ts): a
// throw saying "Verification failed" is a rejection; any other throw means
// the engine could not check at all (null).

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  toEzklProofJson,
  vkMatchesHash,
  type VerifyEvidence,
} from "../src/index.ts";

// The engine ships CommonJS for Node, so it is loaded with require.
const { verify } = createRequire(import.meta.url)(
  "@ezkljs/engine/nodejs/ezkl.js",
) as {
  verify(
    proof: Uint8ClampedArray,
    vk: Uint8ClampedArray,
    settings: Uint8ClampedArray,
    srs: Uint8ClampedArray,
  ): boolean;
};

/** The bundled example's verifying artifacts. */
export const EXAMPLE_ARTIFACTS = new URL(
  "../../../examples/tiny-linear/artifacts/",
  import.meta.url,
);

/** Where the verifying files are: a folder with EZKL's default names, or paths. */
export type VerifierFiles = URL | { vk: string; settings: string; srs: string };

/** A VerifyEvidence that uses this verifying key, settings and SRS. */
export function nodeVerifier(
  files: VerifierFiles = EXAMPLE_ARTIFACTS,
): VerifyEvidence {
  const read = (path: string | URL) =>
    new Uint8ClampedArray(readFileSync(path));
  const [vk, settings, srs] =
    files instanceof URL
      ? [
          read(new URL("vk.key", files)),
          read(new URL("settings.json", files)),
          read(new URL("kzg.srs", files)),
        ]
      : [read(files.vk), read(files.settings), read(files.srs)];
  return async (proof, vkHash) => {
    const proofBytes = new Uint8ClampedArray(
      new TextEncoder().encode(JSON.stringify(toEzklProofJson(proof))),
    );
    const vkMatches = vkMatchesHash(new Uint8Array(vk.buffer), vkHash);
    try {
      return { proofValid: verify(proofBytes, vk, settings, srs), vkMatches };
    } catch (error) {
      const message = String(error);
      if (!message.includes("Verification failed")) return null;
      const reason = message.replace(/^.*Verification failed: /, "");
      return { proofValid: false, vkMatches, reason };
    }
  };
}
