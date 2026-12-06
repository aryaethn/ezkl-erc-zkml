import { describe, expect, it } from "vitest";
import {
  ADAPTERS,
  defaultScenario,
  ezklV22TinyLinear,
  SPEC_PINS,
  type Envelope,
} from "../src/index.ts";

// The product promise: one proof, checked through all four standards.
const tampered: Envelope = structuredClone(ezklV22TinyLinear);
tampered.inference.output = ezklV22TinyLinear.inference.output.replace(
  /c333$/,
  "c334",
) as Envelope["inference"]["output"];

describe.each(Object.entries(ADAPTERS))("%s", (standard, adapter) => {
  it("returns the shared shape, pinned to its spec", () => {
    const result = adapter(ezklV22TinyLinear, defaultScenario);
    expect(result.pin).toBe(SPEC_PINS[standard as keyof typeof SPEC_PINS]);
    expect(result.calls.length).toBeGreaterThan(0);
    for (const call of result.calls)
      expect(call.calldata).toMatch(/^0x[0-9a-f]{8}/);
  });

  it("accepts the valid example (no failing checks)", () => {
    const failing = adapter(ezklV22TinyLinear, defaultScenario).checks.filter(
      (c) => c.status === "fail",
    );
    expect(failing).toEqual([]);
  });

  it("flags a tampered output (at least one failing check)", () => {
    const failing = adapter(tampered, defaultScenario).checks.filter(
      (c) => c.status === "fail",
    );
    expect(failing.length).toBeGreaterThan(0);
  });
});
