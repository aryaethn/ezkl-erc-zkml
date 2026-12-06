import type { Hex } from "viem";
import { z } from "zod";

// Canonical form used everywhere in the domain: "0x" + lowercase hex digits,
// whole bytes only (an even number of digits). "0x" alone = zero bytes.
const CANONICAL_HEX = /^0x([0-9a-f]{2})*$/;

export function isCanonicalHex(value: string): value is Hex {
  return CANONICAL_HEX.test(value);
}

/** Number of bytes in a canonical hex string. */
export function byteLength(value: Hex): number {
  return (value.length - 2) / 2;
}

/**
 * Lenient → canonical: trims, adds a missing "0x", lowercases.
 * Does NOT validate; run the result through a schema.
 */
export function normalizeHex(input: string): string {
  const trimmed = input.trim();
  const body =
    trimmed.startsWith("0x") || trimmed.startsWith("0X")
      ? trimmed.slice(2)
      : trimmed;
  return `0x${body.toLowerCase()}`;
}

/** Explains what is wrong with a (normalized) hex string, or null if it is canonical. */
function describeHexProblem(value: string): string | null {
  if (!value.startsWith("0x")) return "Must start with 0x";
  const body = value.slice(2);
  if (/[^0-9a-fA-F]/.test(body))
    return "Only hex digits 0-9 and a-f are allowed";
  if (/[A-F]/.test(body)) return "Hex digits must be lowercase";
  if (value.length % 2 !== 0)
    return "Odd number of hex digits: bytes need pairs of digits";
  return null;
}

/** Any number of bytes, canonical hex. Typed as viem's `0x${string}`. */
export const hexBytes = z.custom<Hex>(
  (value) => typeof value === "string" && isCanonicalHex(value),
  {
    error: (issue) => describeHexProblem(String(issue.input)) ?? "Invalid hex",
  },
);

/** Exactly `n` bytes, canonical hex. */
export function fixedBytes(n: number) {
  return hexBytes.refine((value) => byteLength(value) === n, {
    error: (issue) =>
      `Must be exactly ${n} bytes (got ${byteLength(issue.input as Hex)})`,
  });
}

export const bytes32 = fixedBytes(32);
