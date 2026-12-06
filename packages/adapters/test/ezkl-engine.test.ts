import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { ezklV22TinyLinear, toEzklProofJson } from "../src/index.ts";

// The real cryptographic check (decision C2): EZKL's own verifier, Node build,
// same WASM as the browser worker. Runs on every CI run (~0.3 s).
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

const dir = new URL(
  "../../../examples/tiny-linear/artifacts/",
  import.meta.url,
);
const bytes = (name: string) =>
  new Uint8ClampedArray(readFileSync(new URL(name, dir)));
const asBytes = (json: unknown) =>
  new Uint8ClampedArray(new TextEncoder().encode(JSON.stringify(json)));

/** Same rule as the worker: a throw saying "Verification failed" is a rejection. */
function verdict(proofJson: unknown): boolean {
  try {
    return verify(
      asBytes(proofJson),
      bytes("vk.key"),
      bytes("settings.json"),
      bytes("kzg.srs"),
    );
  } catch (error) {
    if (String(error).includes("Verification failed")) return false;
    throw error;
  }
}

describe("EZKL engine 22.0.1 on the bundled example", () => {
  const proofJson = toEzklProofJson(ezklV22TinyLinear.proof);

  it("accepts the proof rebuilt from the envelope's evidence", () => {
    expect(verdict(proofJson)).toBe(true);
  });

  it("rejects it when the output instance is altered", () => {
    const tampered = structuredClone(proofJson);
    tampered.instances[0]![1] = "34" + tampered.instances[0]![1]!.slice(2);
    expect(verdict(tampered)).toBe(false);
  });
});
