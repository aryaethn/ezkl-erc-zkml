import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ADAPTERS,
  defaultScenario,
  erc8274Values,
  ezklV22TinyLinear,
  feltFromLittleEndianHex,
  feltToLittleEndianHex,
  loadEzklArtifacts,
  toEzklProofJson,
  vkMatchesHash,
  type ProofVerification,
} from "../src/index.ts";

const repo = new URL("../../../", import.meta.url);
const artifact = (name: string) =>
  readFileSync(new URL(`examples/tiny-linear/artifacts/${name}`, repo));
const e = ezklV22TinyLinear;
const s = defaultScenario;

describe("handing evidence to EZKL", () => {
  it("felt little-endian conversion round-trips", () => {
    for (const felt of [0n, 1n, 0xc333n, 2n ** 255n + 7n]) {
      expect(feltFromLittleEndianHex(feltToLittleEndianHex(felt))).toBe(felt);
    }
  });

  it("rebuilds exactly the instances and proof bytes of EZKL's own proof.json", () => {
    const original = JSON.parse(artifact("proof.json").toString("utf8"));
    const rebuilt = toEzklProofJson(e.proof);
    expect(rebuilt.instances).toEqual(original.instances);
    expect(rebuilt.proof).toEqual(original.proof);
    expect(rebuilt.transcript_type).toBe(original.transcript_type);
    expect(rebuilt.commitment).toBe(original.commitment);
  });

  it("vkMatchesHash: the example's vk.key matches its vkHash; other bytes don't", () => {
    expect(
      vkMatchesHash(new Uint8Array(artifact("vk.key")), e.model.vkHash),
    ).toBe(true);
    expect(vkMatchesHash(new Uint8Array([1, 2, 3]), e.model.vkHash)).toBe(
      false,
    );
  });
});

describe("adapters with a verification result", () => {
  const ok: ProofVerification = { proofValid: true, vkMatches: true };
  const statusOf = (v: ProofVerification | undefined, id: string) =>
    ADAPTERS.erc7992(e, s, v).checks.find((c) => c.id === id)?.status;

  it("no verification yet -> info, verdict still from the bindings", () => {
    expect(statusOf(undefined, "proof-verified")).toBe("info");
    expect(erc8274Values(e, s).verified).toBe(false);
  });

  it("verified -> pass, and every standard passes", () => {
    expect(statusOf(ok, "proof-verified")).toBe("pass");
    expect(statusOf(ok, "model-binding")).toBe("pass");
    for (const adapter of Object.values(ADAPTERS)) {
      expect(
        adapter(e, s, ok).checks.filter((c) => c.status === "fail"),
      ).toEqual([]);
    }
  });

  it("rejected proof -> InvalidProof, and every standard fails", () => {
    const rejected = {
      proofValid: false,
      vkMatches: true,
      reason: "constraint system not satisfied",
    };
    expect(
      ADAPTERS.erc7992(e, s, rejected).checks.find(
        (c) => c.id === "proof-verified",
      )?.message,
    ).toMatch(/^InvalidProof: constraint/);
    for (const adapter of Object.values(ADAPTERS)) {
      expect(
        adapter(e, s, rejected).checks.some((c) => c.status === "fail"),
      ).toBe(true);
    }
  });

  it("wrong verifying key -> ModelMismatch, and the 8274 verdict turns false", () => {
    const wrongKey = { proofValid: true, vkMatches: false };
    expect(statusOf(wrongKey, "model-binding")).toBe("fail");
    expect(erc8274Values(e, s, wrongKey).expectedValid).toBe(false);
  });
});

describe("loadEzklArtifacts (K4: model files optional)", () => {
  const files = {
    vk: new Uint8Array(artifact("vk.key")),
    settings: JSON.parse(artifact("settings.json").toString("utf8")),
    proof: JSON.parse(artifact("proof.json").toString("utf8")),
  };

  it("without network.onnx / network.compiled: no modelHash / circuitHash, everything else derived", () => {
    const { evidence, claims } = loadEzklArtifacts(files, e.inference.nonce);
    expect(claims.modelHash).toBeUndefined();
    expect(claims.circuitHash).toBeUndefined();
    expect(claims.vkHash).toBe(e.model.vkHash);
    expect(claims.inputCommitment).toBe(e.inference.inputCommitment);
    expect(evidence.proof).toEqual(e.proof);
  });

  it("a fresh nonce changes inputCommitment and nothing in the evidence", () => {
    const fresh = loadEzklArtifacts(files, `0x${"22".repeat(32)}`);
    expect(fresh.claims.inputCommitment).not.toBe(e.inference.inputCommitment);
    expect(fresh.evidence).toEqual(
      loadEzklArtifacts(files, e.inference.nonce).evidence,
    );
  });
});
