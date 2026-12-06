import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildEzklEnvelope,
  ERC7992_QUOTES,
  ERC8004_QUOTES,
  ERC8183_QUOTES,
  ERC8274_SETTLEMENT_QUOTES,
  ERC8274_QUOTES,
  ezklV22TinyLinear,
} from "../src/index.ts";

const repo = new URL("../../../", import.meta.url);
const text = (path: string) => readFileSync(new URL(path, repo), "utf8");

describe("spec quotes match the pinned snapshots", () => {
  it.each(Object.entries(ERC7992_QUOTES))("ERC-7992 %s", (_name, quote) => {
    expect(text("specs/erc-7992.md")).toContain(quote);
  });
  it.each(Object.entries(ERC8274_QUOTES))("ERC-8274 %s", (_name, quote) => {
    expect(text("specs/erc-8274.md")).toContain(quote);
  });
  it.each(Object.entries(ERC8004_QUOTES))("ERC-8004 %s", (_name, quote) => {
    expect(text("specs/erc-8004.md")).toContain(quote);
  });
  it.each(Object.entries(ERC8183_QUOTES))("ERC-8183 %s", (_name, quote) => {
    expect(text("specs/erc-8183.md")).toContain(quote);
  });
  it.each(Object.entries(ERC8274_SETTLEMENT_QUOTES))(
    "ERC-8274 settlement %s",
    (_name, quote) => {
      expect(text("specs/erc-8274.md")).toContain(quote);
    },
  );
});

describe("fixture matches the example artifacts", () => {
  const dir = "examples/tiny-linear/artifacts/";
  const bytes = (name: string) =>
    new Uint8Array(readFileSync(new URL(dir + name, repo)));
  const json = (name: string): unknown => JSON.parse(text(dir + name));
  const artifacts = {
    onnx: bytes("network.onnx"),
    compiledCircuit: bytes("network.compiled"),
    vk: bytes("vk.key"),
    settings: json("settings.json"),
    proof: json("proof.json"),
  };
  const claim = {
    modelId: ezklV22TinyLinear.model.modelId,
    uri: ezklV22TinyLinear.model.uri,
    nonce: ezklV22TinyLinear.inference.nonce,
  };

  it("rebuilding from the artifacts gives the committed fixture", () => {
    expect(buildEzklEnvelope(artifacts, claim)).toEqual(ezklV22TinyLinear);
  });

  it("refuses proofs whose input is private (D3)", () => {
    const settings = structuredClone(artifacts.settings) as {
      run_args: { input_visibility: unknown };
    };
    settings.run_args.input_visibility = "Private";
    expect(() => buildEzklEnvelope({ ...artifacts, settings }, claim)).toThrow(
      /hashed/,
    );
  });
});
