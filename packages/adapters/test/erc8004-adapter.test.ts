import { decodeFunctionData, keccak256, parseAbi, stringToHex } from "viem";
import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  defaultScenario,
  erc7992Adapter,
  erc8004Adapter,
  erc8004Values,
  erc8274Values,
  ezklV22TinyLinear,
  type CanonicalValue,
  type Envelope,
} from "../src/index.ts";

describe("canonicalJson (H1)", () => {
  it("is independent of key order and has no whitespace", () => {
    expect(canonicalJson({ b: "2", a: { d: [true, null], c: "x" } })).toBe(
      '{"a":{"c":"x","d":[true,null]},"b":"2"}',
    );
    expect(canonicalJson({ a: "1", b: "2" })).toBe(
      canonicalJson({ b: "2", a: "1" }),
    );
  });

  it("sorts keys like RFC 8785's own example (section 3.2.3)", () => {
    const keys = ["€", "\r", "דּ", "1", "😀", "\u0080", "ö"];
    const doc = Object.fromEntries(keys.map((k) => [k, "v"]));
    // Compare the TEXT: parsing it back would reorder it, because JavaScript
    // objects always list integer-like keys ("1") first.
    const expectedOrder = [
      "\r",
      "1",
      "\u0080",
      "\u00f6",
      "\u20ac",
      "\ud83d\ude00",
      "\ufb33",
    ];
    expect(canonicalJson(doc)).toBe(
      `{${expectedOrder.map((k) => `${JSON.stringify(k)}:"v"`).join(",")}}`,
    );
  });

  it("refuses numbers (they must be decimal strings)", () => {
    expect(() => canonicalJson({ n: 1 } as unknown as CanonicalValue)).toThrow(
      /numbers as decimal strings/,
    );
  });
});

describe("ERC-8004 adapter (H1-H4)", () => {
  const e = ezklV22TinyLinear;
  const s = defaultScenario;
  const v = erc8004Values(e, s);
  const request = JSON.parse(v.requestDocument);
  const response = JSON.parse(v.responseDocument);

  it("H1: requestHash is keccak256 of the canonical request document", () => {
    expect(v.requestHash).toBe(keccak256(stringToHex(v.requestDocument)));
    expect(canonicalJson(request)).toBe(v.requestDocument);
  });

  it("H1: the request holds what verifyInference needs, with inferenceId inside", () => {
    const records = erc7992Adapter(e, s).records;
    const inferenceId = records.find((r) => r.name === "inferenceId")!.value;
    expect(request.erc7992).toMatchObject({
      verifier: s.contracts.erc7992Verifier,
      modelId: e.model.modelId,
      inputCommitment: e.inference.inputCommitment,
      output: e.inference.output,
      inferenceId,
    });
    expect(request.erc7992.proof).toBe(
      records.find((r) => r.name === "proof (blob)")!.value,
    );
    expect(v.requestHash).not.toBe(inferenceId);
  });

  it("H2/H4: response 100, and the response document links the ERC-8274 digest", () => {
    expect(v.response).toBe(100);
    expect(response.requestHash).toBe(v.requestHash);
    expect(response.erc8274.verificationDigest).toBe(
      erc8274Values(e, s).verificationDigest,
    );
    expect(v.responseHash).toBe(keccak256(stringToHex(v.responseDocument)));
  });

  it("H3: tag is the ERC-8274 proofSystem string, in the calldata too", () => {
    const call = erc8004Adapter(e, s).calls[1]!;
    const abi = parseAbi([
      "function validationResponse(bytes32 requestHash, uint8 response, string responseURI, bytes32 responseHash, string tag)",
    ]);
    expect(decodeFunctionData({ abi, data: call.calldata }).args).toEqual([
      v.requestHash,
      100,
      s.responseURI,
      v.responseHash,
      "zk/ezkl",
    ]);
  });

  it("tampered output -> response 0, and the request hash changes too", () => {
    const bad: Envelope = structuredClone(e);
    bad.inference.output = e.inference.output.replace(
      /c333$/,
      "c334",
    ) as Envelope["inference"]["output"];
    const badValues = erc8004Values(bad, s);
    expect(badValues.response).toBe(0);
    expect(badValues.requestHash).not.toBe(v.requestHash);
  });
});
