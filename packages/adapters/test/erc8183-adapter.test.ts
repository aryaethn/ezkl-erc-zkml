import { decodeFunctionData, parseAbi } from "viem";
import { describe, expect, it } from "vitest";
import {
  defaultScenario,
  erc7992Adapter,
  erc8004Values,
  erc8183Adapter,
  erc8274Values,
  ezklV22TinyLinear,
  type Envelope,
} from "../src/index.ts";

const abi = parseAbi([
  "function submit(uint256 jobId, bytes32 deliverable, bytes optParams)",
  "function complete(uint256 jobId, bytes32 reason, bytes optParams)",
]);
const e = ezklV22TinyLinear;
const s = defaultScenario;

describe("ERC-8183 adapter (I1-I3)", () => {
  const result = erc8183Adapter(e, s);

  it("I1: submit's deliverable is the ERC-7992 inferenceId", () => {
    const inferenceId = erc7992Adapter(e, s).records.find(
      (r) => r.name === "inferenceId",
    )!.value;
    const { functionName, args } = decodeFunctionData({
      abi,
      data: result.calls[0]!.calldata,
    });
    expect(functionName).toBe("submit");
    expect(args).toEqual([7n, inferenceId, "0x"]);
  });

  it("I2: complete's reason is the ERC-8274 digest, the same one ERC-8004 records", () => {
    const digest = erc8274Values(e, s).verificationDigest;
    const { functionName, args } = decodeFunctionData({
      abi,
      data: result.calls[1]!.calldata,
    });
    expect(functionName).toBe("complete");
    expect(args).toEqual([7n, digest, "0x"]);
    expect(
      JSON.parse(erc8004Values(e, s).responseDocument).erc8274
        .verificationDigest,
    ).toBe(digest);
  });

  it("I3: an invalid proof gets no complete and no reject", () => {
    const bad: Envelope = structuredClone(e);
    bad.inference.output = e.inference.output.replace(
      /c333$/,
      "c334",
    ) as Envelope["inference"]["output"];
    const badResult = erc8183Adapter(bad, s);
    expect(badResult.calls.map((c) => c.signature)).toEqual([
      "submit(uint256,bytes32,bytes)",
    ]);
    expect(badResult.checks.find((c) => c.id === "settlement")?.status).toBe(
      "fail",
    );
  });
});
