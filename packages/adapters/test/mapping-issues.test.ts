import { readFileSync } from "node:fs";
import { encodePacked, keccak256, toHex } from "viem";
import { describe, expect, it } from "vitest";
import {
  ADAPTERS,
  chosenOptionId,
  decodeOutput,
  DEFAULT_MAPPING_CHOICES,
  defaultScenario,
  ezklV22TinyLinear,
  MAPPING_ISSUES,
  type AdapterResult,
  type MappingChoices,
} from "../src/index.ts";

const repo = new URL("../../../", import.meta.url);
const snapshot = (standard: string) =>
  readFileSync(new URL(`specs/erc-${standard.slice(3)}.md`, repo), "utf8");

const envelope = ezklV22TinyLinear;
const scenario = defaultScenario;
const run = (choices?: MappingChoices) =>
  Object.fromEntries(
    Object.entries(ADAPTERS).map(([id, adapter]) => [
      id,
      adapter(envelope, scenario, undefined, choices),
    ]),
  ) as Record<keyof typeof ADAPTERS, AdapterResult>;
const record = (result: AdapterResult, name: string) =>
  result.records.find((r) => r.name === name)!.value;

describe("mapping issues", () => {
  it("has unique ids and at least two options each", () => {
    const ids = MAPPING_ISSUES.map((issue) => issue.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const issue of MAPPING_ISSUES)
      expect(issue.options.length).toBeGreaterThanOrEqual(2);
  });

  it.each(MAPPING_ISSUES.map((issue) => [issue.id, issue] as const))(
    "%s: every quote is in its own standard's pinned snapshot",
    (_id, issue) => {
      for (const quote of issue.quotes)
        expect(snapshot(quote.standard)).toContain(quote.text);
    },
  );

  it.each(MAPPING_ISSUES.map((issue) => [issue.id, issue] as const))(
    "%s: every highlighted target exists",
    (_id, issue) => {
      const results = run();
      for (const target of issue.affects) {
        if (target.in === "envelope") {
          const [root, ...rest] = target.field.split(".");
          const source: unknown = root === "scenario" ? scenario : envelope;
          const path = root === "scenario" ? rest : [root!, ...rest];
          const value = path.reduce<unknown>(
            (node, key) => (node as Record<string, unknown>)[key],
            source,
          );
          expect(value, target.field).toBeDefined();
        } else {
          const result = results[target.in];
          const names = [
            ...result.records.map((r) => r.name),
            ...result.calls.flatMap((c) => c.args.map((a) => a.name)),
          ];
          expect(names, `${target.in} ${target.name}`).toContain(target.name);
        }
      }
    },
  );

  it("the kit's choice is one of the options, for live issues the default", () => {
    for (const issue of MAPPING_ISSUES) {
      const chosen = chosenOptionId(issue, DEFAULT_MAPPING_CHOICES);
      expect(issue.options.map((o) => o.id)).toContain(chosen);
    }
    const live = MAPPING_ISSUES.filter((issue) => issue.choice !== undefined);
    expect(live.map((issue) => issue.choice).sort()).toEqual(
      Object.keys(DEFAULT_MAPPING_CHOICES).sort(),
    );
  });
});

describe("live mapping choices", () => {
  const base = run();

  it("omitting choices equals passing the defaults", () => {
    expect(run(DEFAULT_MAPPING_CHOICES)).toEqual(base);
  });

  it("inputHash = EZKL input hash: changes 8274 and everything downstream, not 7992", () => {
    const alt = run({ ...DEFAULT_MAPPING_CHOICES, inputHash: "ezklInputHash" });
    const expected = toHex(BigInt(envelope.proof.instances[0]!), { size: 32 });
    expect(record(alt.erc8274, "inputHash")).toBe(expected);
    expect(expected).not.toBe(envelope.inference.inputCommitment);
    const digest = record(alt.erc8274, "verificationDigest");
    expect(digest).not.toBe(record(base.erc8274, "verificationDigest"));
    expect(record(alt.erc8183, "reason")).toBe(digest);
    expect(alt.erc8004.records).not.toEqual(base.erc8004.records);
    expect(alt.erc7992).toEqual(base.erc7992);
  });

  it("outputHash = packed outputs", () => {
    const alt = run({
      ...DEFAULT_MAPPING_CHOICES,
      outputHash: "keccakPackedOutputs",
    });
    const outputs = [...decodeOutput(envelope.inference.output)!];
    expect(record(alt.erc8274, "outputHash")).toBe(
      keccak256(encodePacked(["uint256[]"], [outputs])),
    );
    expect(record(alt.erc8274, "outputHash")).not.toBe(
      record(base.erc8274, "outputHash"),
    );
  });

  it("requestHash = inferenceId: changes 8004 only", () => {
    const alt = run({ ...DEFAULT_MAPPING_CHOICES, requestHash: "inferenceId" });
    expect(record(alt.erc8004, "requestHash")).toBe(
      record(base.erc7992, "inferenceId"),
    );
    expect(record(alt.erc8004, "responseHash")).not.toBe(
      record(base.erc8004, "responseHash"),
    );
    expect(alt.erc8274).toEqual(base.erc8274);
    expect(alt.erc8183).toEqual(base.erc8183);
  });
});
