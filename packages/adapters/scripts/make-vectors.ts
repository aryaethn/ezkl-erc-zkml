// Writes the official vector pack for the bundled example (decision V1):
//   pnpm --filter @ezkl-erc-zkml/adapters make-vectors
// A test (test/vectors.test.ts) rebuilds it on every CI run and fails if the
// committed file differs, so any change in an expected value is a visible diff.

import { writeFileSync } from "node:fs";
import {
  buildVectorPack,
  DEFAULT_MAPPING_CHOICES,
  defaultScenario,
  ezklV22TinyLinear,
  serializeVectorPack,
} from "../src/index.ts";
import { nodeVerifier } from "./nodeVerifier.ts";

export const VECTOR_PACK_FILE = new URL(
  "../../../vectors/tiny-linear.vectors.json",
  import.meta.url,
);

export async function makeExamplePack() {
  return buildVectorPack(
    { envelope: ezklV22TinyLinear, scenario: defaultScenario },
    DEFAULT_MAPPING_CHOICES,
    nodeVerifier(),
  );
}

// Run as a script (not when a test imports this file).
if (import.meta.url === `file://${process.argv[1]}`) {
  const pack = await makeExamplePack();
  writeFileSync(VECTOR_PACK_FILE, serializeVectorPack(pack));
  console.log(
    `Wrote ${pack.cases.length} cases to ${VECTOR_PACK_FILE.pathname}`,
  );
}
