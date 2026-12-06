import { keccak256, slice, stringToHex, toHex } from "viem";
import { describe, expect, it } from "vitest";
import {
  BN254_FIELD_MODULUS,
  commitArtifact,
  COMMITMENT_DOMAINS,
  decodeEzklOutput,
  decodeOutput,
  encodeOutput,
  feltFromLittleEndianHex,
  normalizeHex,
  proofSystemIdFromName,
  uint256Decimal,
} from "../src/index.ts";

describe("proofSystemIdFromName (ERC-7992)", () => {
  it("is the first 4 bytes of keccak256 of the UTF-8 name", () => {
    const name = "groth16-bn254-v1";
    expect(proofSystemIdFromName(name)).toBe(
      slice(keccak256(stringToHex(name)), 0, 4),
    );
    expect(proofSystemIdFromName(name)).toHaveLength(2 + 8);
  });
  it("gives the kit's EZKL id (regression)", () => {
    expect(proofSystemIdFromName("ezkl-halo2-kzg-bn254-v1")).toBe("0xe7c18c5f");
  });
});

describe("uint256Decimal", () => {
  it.each([
    ["0", true],
    ["1", true],
    [(2n ** 256n - 1n).toString(), true],
    [(2n ** 256n).toString(), false],
    ["007", false],
    ["-1", false],
    ["1.5", false], // used to crash: BigInt("1.5") throws
    ["", false],
  ])("%s -> valid %s", (value, valid) => {
    expect(uint256Decimal.safeParse(value).success).toBe(valid);
  });
});

describe("commitArtifact (D2)", () => {
  it("separates domains: same bytes, different hash per domain", () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const hashes = Object.values(COMMITMENT_DOMAINS).map((d) =>
      commitArtifact(d, bytes),
    );
    expect(new Set(hashes).size).toBe(3);
    expect(hashes).not.toContain(keccak256(bytes));
  });
});

describe("output encoding (D4)", () => {
  it("round-trips uint256[]", () => {
    const values = [0n, 49971n, BN254_FIELD_MODULUS - 1n];
    expect(decodeOutput(encodeOutput(values))).toEqual(values);
  });
  it("returns null for bytes that are not a uint256[] encoding", () => {
    expect(decodeOutput("0x1234")).toBeNull();
  });
  it("decodes EZKL fixed-point, including negatives (p - x)", () => {
    expect(decodeEzklOutput(encodeOutput([49971n]), 13)).toEqual([
      49971 / 8192,
    ]);
    expect(
      decodeEzklOutput(encodeOutput([BN254_FIELD_MODULUS - 8192n]), 13),
    ).toEqual([-1]);
  });
});

describe("EZKL felts", () => {
  it("reads 32-byte little-endian hex", () => {
    expect(feltFromLittleEndianHex("33c3" + "00".repeat(30))).toBe(0xc333n);
    expect(toHex(feltFromLittleEndianHex("01" + "00".repeat(31)))).toBe("0x1");
  });
  it("rejects anything else", () => {
    expect(() => feltFromLittleEndianHex("33c3")).toThrow();
  });
});

describe("normalizeHex", () => {
  it("adds 0x, trims, lowercases", () => {
    expect(normalizeHex("  ABcd ")).toBe("0xabcd");
    expect(normalizeHex("0XFF")).toBe("0xff");
  });
});
