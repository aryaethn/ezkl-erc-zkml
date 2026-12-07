import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COMPILED_FILE,
  compileContracts,
} from "../scripts/compile-contracts.ts";

// The committed bytecode must be exactly what the committed sources compile
// to (decision F3): a source change without recompiling fails CI.
describe("reference contracts", () => {
  it("src/contracts/compiled.ts is up to date (else run compile-contracts and review the diff)", () => {
    expect(readFileSync(COMPILED_FILE, "utf8")).toBe(compileContracts());
  });
});
