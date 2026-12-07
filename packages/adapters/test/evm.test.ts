import { readFileSync } from "node:fs";
import { bytesToHex, type Hex } from "viem";
import { describe, expect, it } from "vitest";
import { ezklV22TinyLinear, type Envelope } from "../src/index.ts";
import {
  evmVerifierCalldata,
  evmVerify,
  MAX_CONTRACT_SIZE,
} from "../src/evm.ts";

const dir = new URL(
  "../../../examples/tiny-linear/artifacts/",
  import.meta.url,
);
const verifierBytecode = readFileSync(
  new URL("verifier.bin", dir),
  "utf8",
).trim() as Hex;
const proof = ezklV22TinyLinear.proof;

function flipLast<T extends string>(hex: T): T {
  return (hex.slice(0, -1) + (hex.at(-1) === "0" ? "1" : "0")) as T;
}

describe("EZKL's Solidity verifier in the EVM", () => {
  it("our verifyProof calldata is byte-identical to EZKL's own encoding", () => {
    const ezkl = bytesToHex(
      new Uint8Array(readFileSync(new URL("calldata.bin", dir))),
    );
    expect(evmVerifierCalldata(proof)).toBe(ezkl);
  });

  it("accepts the example proof, and reports gas and contract size", async () => {
    const result = await evmVerify(verifierBytecode, proof);
    expect(result.accepted).toBe(true);
    expect(result.reverted).toBe(false);
    expect(result.gasUsed).toBeGreaterThan(100_000n);
    expect(result.gasUsed).toBeLessThan(2_000_000n);
    expect(result.codeSize).toBeGreaterThan(0);
    console.log(
      `verifyProof gas ${result.gasUsed}, runtime size ${result.codeSize} bytes (limit ${MAX_CONTRACT_SIZE})`,
    );
  });

  it("rejects a tampered proof", async () => {
    const tampered: Envelope["proof"] = {
      ...proof,
      bytes: flipLast(proof.bytes),
    };
    const result = await evmVerify(verifierBytecode, tampered);
    expect(result.accepted).toBe(false);
  });

  it("rejects a changed public output", async () => {
    const instances = [...proof.instances];
    instances[1] = (BigInt(instances[1]!) + 1n).toString();
    const result = await evmVerify(verifierBytecode, { ...proof, instances });
    expect(result.accepted).toBe(false);
  });

  it("throws when the bytecode cannot be deployed", async () => {
    await expect(evmVerify("0xfe", proof)).rejects.toThrow(
      /could not be deployed/,
    );
  });
});

describe("parseVerifierBytecode", () => {
  it("reads 0x-hex text, bare hex, and Foundry / solc JSON", async () => {
    const { parseVerifierBytecode } = await import("../src/evm.ts");
    expect(parseVerifierBytecode(verifierBytecode + "\n")).toBe(
      verifierBytecode,
    );
    expect(parseVerifierBytecode(verifierBytecode.slice(2))).toBe(
      verifierBytecode,
    );
    expect(
      parseVerifierBytecode(
        JSON.stringify({ bytecode: { object: verifierBytecode } }),
      ),
    ).toBe(verifierBytecode);
    expect(
      parseVerifierBytecode(
        JSON.stringify({
          evm: { bytecode: { object: verifierBytecode.slice(2) } },
        }),
      ),
    ).toBe(verifierBytecode);
    expect(() => parseVerifierBytecode("hello")).toThrow(/not hex/);
    expect(() => parseVerifierBytecode("{}")).toThrow(/No bytecode/);
  });
});
