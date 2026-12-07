import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkVectorPack,
  vectorPackSchema,
  type VectorPack,
} from "../src/index.ts";
import { VECTOR_PACK_FILE } from "../scripts/make-vectors.ts";

const committed = () =>
  JSON.parse(readFileSync(VECTOR_PACK_FILE, "utf8")) as VectorPack;

describe("vectorPackSchema", () => {
  it("accepts the committed pack unchanged", () => {
    const raw = committed();
    const parsed = vectorPackSchema.parse(raw);
    expect(parsed).toEqual(raw);
  });

  it("rejects another format with a clear message", () => {
    const result = vectorPackSchema.safeParse({ ...committed(), format: "x" });
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.message).toMatch(/Not a .* pack/);
  });

  it("points at the exact field of a broken case", () => {
    const raw = committed();
    raw.cases[3]!.envelope.model.vkHash = "0x1234";
    const result = vectorPackSchema.safeParse(raw);
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.path).toEqual([
      "cases",
      3,
      "envelope",
      "model",
      "vkHash",
    ]);
  });
});

describe("checkVectorPack", () => {
  it("the committed pack matches the kit as it is today", () => {
    const check = checkVectorPack(committed());
    expect(check.matching).toBe(8);
    for (const c of check.cases)
      for (const s of Object.values(c.standards)) {
        expect(s.diffs).toEqual([]);
        expect(s.pinChanged).toBeNull();
      }
  });

  it("reports exactly the value that differs", () => {
    const pack = committed();
    const record = pack.cases[0]!.expected.erc8274.records.find(
      (r) => r.name === "verificationDigest",
    )!;
    const original = record.value;
    record.value = original.slice(0, -2) + "00";
    const check = checkVectorPack(pack);
    expect(check.matching).toBe(7);
    expect(check.cases[0]!.standards.erc8274.diffs).toEqual([
      {
        what: "record verificationDigest",
        expected: record.value,
        actual: original,
      },
    ]);
    expect(check.cases[0]!.standards.erc7992.diffs).toEqual([]);
  });

  it("names a changed calldata and a changed check status", () => {
    const pack = committed();
    const expected = pack.cases[1]!.expected.erc7992;
    expected.calls[1]!.calldata = (expected.calls[1]!.calldata.slice(0, -1) +
      "f") as `0x${string}`;
    expected.checks[0]!.status = "fail";
    const whats = checkVectorPack(pack).cases[1]!.standards.erc7992.diffs.map(
      (d) => d.what,
    );
    expect(whats).toEqual([
      "call 2 verifyInference: calldata",
      "check model-status",
    ]);
  });

  it("notes a pack made against another spec revision (A5)", () => {
    const pack = committed();
    pack.pins.erc8274 = { ...pack.pins.erc8274, commit: "a1b2c3d4" };
    const s = checkVectorPack(pack).cases[0]!.standards;
    expect(s.erc8274.pinChanged).toEqual({
      pack: "a1b2c3d4",
      kit: "f18931ab2bd4b8c2927b7454a9db20d4f0b4ea90",
    });
    expect(s.erc7992.pinChanged).toBeNull();
  });
});
