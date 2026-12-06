// Canonical JSON for hashing (decision H1): one value -> exactly one string,
// so every tool that hashes the same document gets the same keccak256.
//
// Rules: object keys sorted, no whitespace, strings escaped by JSON.stringify.
// For documents made only of strings, booleans, null, arrays and objects this
// is byte-identical to RFC 8785 (JSON Canonicalization Scheme). Numbers are
// REFUSED: the hard part of RFC 8785 is number formatting, and every number in
// our documents (ids, amounts) is a uint256 written as a decimal string anyway.

export type CanonicalValue =
  | string
  | boolean
  | null
  | readonly CanonicalValue[]
  | { readonly [key: string]: CanonicalValue };

export function canonicalJson(value: CanonicalValue): string {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string"
  ) {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (typeof value === "object") {
    const keys = Object.keys(value).sort(); // UTF-16 code unit order, as RFC 8785
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, CanonicalValue>)[key]!)}`).join(",")}}`;
  }
  throw new TypeError(
    `canonicalJson: ${typeof value} is not allowed (write numbers as decimal strings)`,
  );
}
