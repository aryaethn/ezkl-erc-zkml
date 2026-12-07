import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ezklV22TinyLinear } from "@ezkl-erc-zkml/adapters";
import { EXIT, run } from "../src/cli.ts";

const repo = new URL("../../../", import.meta.url).pathname;
const example = join(repo, "examples/tiny-linear/artifacts");
const committedPack = join(repo, "vectors/tiny-linear.vectors.json");
// The example's fixed claims (scripts/make-fixture.ts).
const exampleClaims = [
  "--model-id",
  ezklV22TinyLinear.model.modelId,
  "--uri",
  ezklV22TinyLinear.model.uri,
  "--nonce",
  ezklV22TinyLinear.inference.nonce,
];

/** Runs the CLI in-process and captures what it printed. */
async function cli(...argv: string[]) {
  let out = "";
  let err = "";
  const code = await run(argv, {
    out: (t) => void (out += t),
    err: (t) => void (err += t),
    cwd: repo,
  });
  return { code, out, err };
}

const temp: string[] = [];
/** A copy of the example folder, changed by `edit`. */
function exampleCopy(edit: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "ezkl-cli-"));
  temp.push(dir);
  cpSync(example, dir, { recursive: true });
  edit(dir);
  return dir;
}
afterAll(() =>
  temp.forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);

describe("vectors", () => {
  it("builds a pack byte-identical to the committed one (Node script, browser, CLI agree)", async () => {
    const { code, out } = await cli("vectors", example, ...exampleClaims);
    expect(code).toBe(EXIT.ok);
    expect(out).toBe(readFileSync(committedPack, "utf8"));
  });
});

describe("verify", () => {
  it("accepts the example (exit 0)", async () => {
    const { code, out } = await cli("verify", example);
    expect(code).toBe(EXIT.ok);
    expect(out).toContain("Verified");
  });

  it("rejects a tampered proof (exit 1), naming the revert", async () => {
    const dir = exampleCopy((d) => {
      const proof = JSON.parse(readFileSync(join(d, "proof.json"), "utf8"));
      const last = proof.hex_proof.at(-1) === "0" ? "1" : "0";
      proof.hex_proof = proof.hex_proof.slice(0, -1) + last;
      writeFileSync(join(d, "proof.json"), JSON.stringify(proof));
    });
    const { code, out } = await cli("verify", dir, "--json");
    expect(code).toBe(EXIT.failed);
    const result = JSON.parse(out);
    expect(result.verification.proofValid).toBe(false);
    expect(result.outcome.revert.error).toBe("InvalidProof()");
  });
});

describe("calldata", () => {
  it("gives all four standards as JSON", async () => {
    const { code, out } = await cli(
      "calldata",
      example,
      ...exampleClaims,
      "--json",
    );
    expect(code).toBe(EXIT.ok);
    const result = JSON.parse(out);
    expect(Object.keys(result.standards)).toEqual([
      "erc7992",
      "erc8274",
      "erc8004",
      "erc8183",
    ]);
    expect(result.standards.erc8274.outcome.value).toBe("valid");
    expect(
      result.standards.erc8183.calls.map(
        (c: { signature: string }) => c.signature,
      ),
    ).toEqual([
      "submit(uint256,bytes32,bytes)",
      "complete(uint256,bytes32,bytes)",
    ]);
  });

  it("follows --choice and rejects an unknown one (exit 2)", async () => {
    const alt = await cli(
      "calldata",
      example,
      ...exampleClaims,
      "--json",
      "--choice",
      "requestHash=inferenceId",
    );
    const r = JSON.parse(alt.out);
    expect(r.mappingChoices.requestHash).toBe("inferenceId");
    const bad = await cli("calldata", example, "--choice", "requestHash=nope");
    expect(bad.code).toBe(EXIT.usage);
    expect(bad.err).toContain("--choice");
  });
});

describe("check", () => {
  it("the committed pack matches (exit 0)", async () => {
    const { code, out } = await cli("check", committedPack);
    expect(code).toBe(EXIT.ok);
    expect(out).toContain("All 8 cases match");
  });

  it("an edited pack differs (exit 1), with the changed byte marked", async () => {
    const pack = JSON.parse(readFileSync(committedPack, "utf8"));
    const digest = pack.cases[0].expected.erc8274.records.find(
      (r: { name: string }) => r.name === "verificationDigest",
    );
    digest.value =
      digest.value.slice(0, -2) + (digest.value.endsWith("00") ? "01" : "00");
    const dir = exampleCopy(() => {});
    const file = join(dir, "edited.json");
    writeFileSync(file, JSON.stringify(pack));
    const { code, out } = await cli("check", file);
    expect(code).toBe(EXIT.failed);
    expect(out).toContain("1 of 8 cases differ");
    expect(out).toContain("erc8274 record verificationDigest: byte 31 differ");
    expect(out).toMatch(/pack 0x….*\[[0-9a-f]{2}\]/);
  });

  it("a file that is not a pack is a usage error (exit 2)", async () => {
    const dir = exampleCopy(() => {});
    writeFileSync(join(dir, "x.json"), "{}");
    const { code, err } = await cli("check", join(dir, "x.json"));
    expect(code).toBe(EXIT.usage);
    expect(err).toContain("not a valid vector pack");
  });
});

describe("inputs and usage (exit 2)", () => {
  it("a missing model file names the file and the way out", async () => {
    const dir = exampleCopy((d) => rmSync(join(d, "network.onnx")));
    const { code, err } = await cli("envelope", dir);
    expect(code).toBe(EXIT.usage);
    expect(err).toContain("network.onnx");
    expect(err).toContain("--model-hash");
  });

  it("an unknown command or option is a usage error", async () => {
    expect((await cli("frobnicate", example)).code).toBe(EXIT.usage);
    expect((await cli("verify", example, "--colour")).code).toBe(EXIT.usage);
  });
});

describe("the real process", () => {
  it("main.ts wires run() to the exit code", () => {
    const main = join(repo, "packages/cli/src/main.ts");
    expect(
      execFileSync("node", [main, "--help"], { encoding: "utf8" }),
    ).toContain("Usage");
    const failed = spawnSync(
      "node",
      [main, "check", join(repo, "package.json")],
      { encoding: "utf8" },
    );
    expect(failed.status).toBe(EXIT.usage);
  });
});

describe("calldata --json scenario", () => {
  it("includes the scenario it used, which works as a --scenario file", async () => {
    const first = JSON.parse(
      (await cli("calldata", example, ...exampleClaims, "--json")).out,
    );
    expect(first.scenario.chain).toBe("eip155:11155111");
    const dir = exampleCopy(() => {});
    const file = join(dir, "scenario.json");
    writeFileSync(file, JSON.stringify({ ...first.scenario, jobId: "8" }));
    const second = JSON.parse(
      (
        await cli(
          "calldata",
          example,
          ...exampleClaims,
          "--json",
          "--scenario",
          file,
        )
      ).out,
    );
    expect(second.scenario.jobId).toBe("8");
    expect(second.standards.erc8183.calls[0].args[0].value).toBe("8");
  });
});

describe("verify --evm (step E)", () => {
  it("runs the Solidity verifier too: accepted, with gas and size", async () => {
    const { code, out } = await cli("verify", example, "--evm", "--json");
    expect(code).toBe(EXIT.ok);
    const r = JSON.parse(out);
    expect(r.evm.accepted).toBe(true);
    expect(r.evm.gasUsed).toBe("572515");
    expect(r.evm.codeSize).toBeLessThanOrEqual(r.evm.maxCodeSize);
    expect(r.verifiersAgree).toBe(true);
  });

  it("both verifiers reject a tampered proof, and agree (exit 1)", async () => {
    const dir = exampleCopy((d) => {
      const proof = JSON.parse(readFileSync(join(d, "proof.json"), "utf8"));
      proof.hex_proof =
        proof.hex_proof.slice(0, -1) +
        (proof.hex_proof.at(-1) === "0" ? "1" : "0");
      writeFileSync(join(d, "proof.json"), JSON.stringify(proof));
    });
    const r = JSON.parse((await cli("verify", dir, "--evm", "--json")).out);
    expect(r.verification.proofValid).toBe(false);
    expect(r.evm.accepted).toBe(false);
    expect(r.verifiersAgree).toBe(true);
  });

  it("reports a disagreement as a failure", async () => {
    // A fake 'verifier' whose verifyProof always returns true: creation code
    // that deploys the runtime PUSH1 1, PUSH1 0, MSTORE, PUSH1 32, PUSH1 0, RETURN.
    const alwaysTrue = "0x600a600c600039600a6000f3600160005260206000f3";
    const dir = exampleCopy((d) => {
      const proof = JSON.parse(readFileSync(join(d, "proof.json"), "utf8"));
      proof.hex_proof =
        proof.hex_proof.slice(0, -1) +
        (proof.hex_proof.at(-1) === "0" ? "1" : "0");
      writeFileSync(join(d, "proof.json"), JSON.stringify(proof));
      writeFileSync(join(d, "verifier.bin"), alwaysTrue);
    });
    const { code, out } = await cli("verify", dir, "--evm");
    expect(code).toBe(EXIT.failed);
    expect(out).toContain("DISAGREE");
  });

  it("without a verifier file it says how to give one (exit 2)", async () => {
    const dir = exampleCopy((d) => rmSync(join(d, "verifier.bin")));
    const { code, err } = await cli("verify", dir, "--evm");
    expect(code).toBe(EXIT.usage);
    expect(err).toContain("--verifier");
  });
});

describe("simulate (step F)", () => {
  it("every standard's calls run as predicted on the example (exit 0)", async () => {
    const { code, out } = await cli(
      "simulate",
      example,
      ...exampleClaims,
      "--json",
    );
    expect(code).toBe(EXIT.ok);
    const r = JSON.parse(out);
    expect(r.allMatch).toBe(true);
    for (const standard of ["erc7992", "erc8274", "erc8004", "erc8183"])
      expect(r.standards[standard].status).toBe("ran");
  });

  it("a tampered proof: the predicted reverts really happen (still exit 0)", async () => {
    const dir = exampleCopy((d) => {
      const proof = JSON.parse(readFileSync(join(d, "proof.json"), "utf8"));
      proof.hex_proof =
        proof.hex_proof.slice(0, -1) +
        (proof.hex_proof.at(-1) === "0" ? "1" : "0");
      writeFileSync(join(d, "proof.json"), JSON.stringify(proof));
    });
    const { code, out } = await cli("simulate", dir, "--json");
    expect(code).toBe(EXIT.ok);
    const verify = JSON.parse(out).standards.erc7992.calls[1];
    expect(verify.execution.kind).toBe("revert");
    expect(verify.matches).toBe(true);
  });

  it("without a verifier file it says how to give one (exit 2)", async () => {
    const dir = exampleCopy((d) => rmSync(join(d, "verifier.bin")));
    const { code, err } = await cli("simulate", dir);
    expect(code).toBe(EXIT.usage);
    expect(err).toContain("--verifier");
  });
});
