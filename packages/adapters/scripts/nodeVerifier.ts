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

/** A VerifyEvidence that uses the vk, settings and SRS in `dir`. */
export function nodeVerifier(dir: URL = EXAMPLE_ARTIFACTS): VerifyEvidence {
  const read = (name: string) =>
    new Uint8ClampedArray(readFileSync(new URL(name, dir)));
  const [vk, settings, srs] = [
    read("vk.key"),
    read("settings.json"),
    read("kzg.srs"),
  ];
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
