// Readable diffs of two long values (decision A3). A 4 KB calldata that
// differs in one byte must show THAT byte, not two walls of hex. Pure logic:
// the web app draws it with DiffValue, the CLI as text (step B).

export type Segment = { text: string; changed: boolean };
export type ValueDiffView = {
  expected: Segment[];
  actual: Segment[];
  /** In words, e.g. "bytes 36-67 differ". */
  summary: string;
};

const HEX = /^0x[0-9a-f]*$/;
const CONTEXT_BYTES = 2;
const MAX_WINDOWS = 4;
const CONTEXT_CHARS = 24;

export function diffValues(expected: string, actual: string): ValueDiffView {
  return HEX.test(expected) && HEX.test(actual)
    ? diffHex(expected, actual)
    : diffText(expected, actual);
}

const bytesOf = (hex: string) => hex.slice(2).match(/../g) ?? [];

function diffHex(expected: string, actual: string): ValueDiffView {
  const e = bytesOf(expected);
  const a = bytesOf(actual);
  const length = Math.max(e.length, a.length);

  // Byte offsets that differ, grouped into ranges (gaps of up to 4 equal
  // bytes are merged, so one changed word is one range, not four).
  const ranges: [number, number][] = [];
  for (let i = 0; i < length; i++) {
    if (e[i] === a[i]) continue;
    const last = ranges.at(-1);
    if (last && i - last[1] <= 4) last[1] = i;
    else ranges.push([i, i]);
  }

  const shown = ranges.slice(0, MAX_WINDOWS);
  const row = (bytes: string[]): Segment[] => {
    const out: Segment[] = [{ text: "0x", changed: false }];
    let cursor = 0;
    for (const [from, to] of shown) {
      const start = Math.max(0, from - CONTEXT_BYTES);
      const end = Math.min(length - 1, to + CONTEXT_BYTES);
      if (start > cursor) out.push({ text: "…", changed: false });
      for (let i = Math.max(start, cursor); i <= end; i++) {
        const byte = bytes[i] ?? "  "; // past the end of the shorter value
        const changed = e[i] !== a[i];
        const previous = out.at(-1)!;
        if (previous.changed === changed && previous.text !== "…")
          previous.text += byte;
        else out.push({ text: byte, changed });
      }
      cursor = end + 1;
    }
    if (cursor < length) out.push({ text: "…", changed: false });
    return out;
  };

  const describe = ([from, to]: [number, number]) =>
    from === to ? `byte ${from}` : `bytes ${from}–${to}`;
  // Count the bytes that really differ: ranges also contain equal bytes
  // from merged gaps, so adding up ranges overstates it (found 2026-12-07:
  // "all 32 bytes differ" for a hash with one equal byte).
  let differing = 0;
  for (let i = 0; i < length; i++) if (e[i] !== a[i]) differing++;
  let summary =
    differing === length
      ? `all ${length} bytes differ`
      : differing * 2 >= length
        ? `${differing} of ${length} bytes differ`
        : `${shown.map(describe).join(", ")} differ`;
  if (ranges.length > MAX_WINDOWS)
    summary += `, and ${ranges.length - MAX_WINDOWS} more ranges`;
  if (e.length !== a.length)
    summary += ` (lengths ${e.length} and ${a.length} bytes)`;

  return { expected: row(e), actual: row(a), summary };
}

function diffText(expected: string, actual: string): ValueDiffView {
  let prefix = 0;
  while (
    prefix < expected.length &&
    prefix < actual.length &&
    expected[prefix] === actual[prefix]
  )
    prefix++;
  let suffix = 0;
  while (
    suffix < expected.length - prefix &&
    suffix < actual.length - prefix &&
    expected[expected.length - 1 - suffix] ===
      actual[actual.length - 1 - suffix]
  )
    suffix++;

  const row = (value: string): Segment[] => {
    const head = value.slice(Math.max(0, prefix - CONTEXT_CHARS), prefix);
    const middle = value.slice(prefix, value.length - suffix);
    const tail = value.slice(
      value.length - suffix,
      value.length - suffix + CONTEXT_CHARS,
    );
    return [
      ...(prefix > CONTEXT_CHARS ? [{ text: "…", changed: false }] : []),
      { text: head, changed: false },
      { text: middle, changed: true },
      { text: tail, changed: false },
      ...(suffix > CONTEXT_CHARS ? [{ text: "…", changed: false }] : []),
    ].filter((s) => s.text !== "");
  };

  return {
    expected: row(expected),
    actual: row(actual),
    summary: `differs from character ${prefix}`,
  };
}
