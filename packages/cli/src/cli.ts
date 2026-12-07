import { readFileSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  ADAPTERS,
  buildEzklEnvelope,
  buildVectorPack,
  checkVectorPack,
  decodeEzklOutput,
  defaultScenario,
  DEFAULT_MAPPING_CHOICES,
  diffValues,
  erc7992Adapter,
  mappingChoicesSchema,
  MAX_PACK_BYTES,
  scenarioSchema,
  serializeVectorPack,
  vectorPackSchema,
  type AdapterResult,
  type Envelope,
  type MappingChoices,
  type ProofVerification,
  type Scenario,
  type StandardId,
} from "@ezkl-erc-zkml/adapters";
import {
  EZKL_FILE_NAMES,
  EzklFileError,
  nodeVerifier,
  readEzklFiles,
  resolveEzklPaths,
  type EzklRole,
} from "@ezkl-erc-zkml/adapters/node";
import { allMatch, dryRun } from "@ezkl-erc-zkml/adapters/dry-run";
import {
  EVM_HARDFORK,
  evmVerify,
  MAX_CONTRACT_SIZE,
  parseVerifierBytecode,
  type EvmVerification,
} from "@ezkl-erc-zkml/adapters/evm";

// The command-line tool (step B). run() is the whole program: it takes the
// arguments and where to write, and RETURNS the exit code (B4). It never calls
// process.exit or touches the real terminal, so tests can run it in-process.

export type Io = {
  out: (text: string) => void;
  err: (text: string) => void;
  /** Relative paths are resolved against this folder. */
  cwd: string;
};

/** B4: 0 = success, 1 = the check failed, 2 = wrong usage or bad input. */
export const EXIT = { ok: 0, failed: 1, usage: 2 } as const;

/** Wrong usage or unusable input: reported, then exit code 2. */
class UsageError extends Error {}

export const HELP = `ezkl-erc-zkml: check one EZKL proof against ERC-7992, ERC-8274, ERC-8004 and ERC-8183

Usage (from the repository root):
  pnpm ezkl-erc-zkml <command> [options]

Commands:
  envelope <dir>     Build the proof envelope from the EZKL files in <dir>
  verify <dir>       Verify the proof with EZKL and run the ERC-7992 checks
                     (--evm: also run the Solidity verifier in an EVM)
  calldata <dir>     Every standard's calls, calldata and expected outcome
  vectors <dir>      Build a conformance vector pack (8 cases, real verification)
  check <pack.json>  Re-run a vector pack against the current adapters
  simulate <dir>     Dry-run every standard's calls against the kit's reference
                     contracts in an in-memory EVM (needs verifier.bin)

Options:
  --json                  Machine-readable output (for scripts and agents)
  -o, --out <file>        vectors: write the pack here instead of stdout
  --scenario <file.json>  Chain, contracts and ids (default: the kit's example)
  --choice <key=value>    A mapping choice, e.g. inputHash=ezklInputHash (repeatable)
  --model-id <uint256>    Registry model id (default: 1)
  --uri <text>            Model URI (default: urn:example:model)
  --nonce <bytes32>       Input-commitment nonce (default: random)
  --model-hash <bytes32>  Use instead of hashing network.onnx
  --circuit-hash <bytes32> Use instead of hashing network.compiled
  --proof, --settings, --vk, --srs, --onnx, --compiled <path>
                          A file with a non-default name
  --no-verify             calldata: skip EZKL verification (assume the proof is valid)
  --evm                   verify: also run EZKL's Solidity verifier in an in-memory
                          EVM, and report gas used and contract size
  --verifier <path>       The compiled verifier (default: <dir>/verifier.bin; hex,
                          or a Foundry / solc JSON artifact)
  -h, --help              This help

Exit codes: 0 success, 1 check failed (invalid proof, failed binding,
pack differs), 2 wrong usage or unusable input.
`;

const options = {
  json: { type: "boolean" },
  out: { type: "string", short: "o" },
  scenario: { type: "string" },
  choice: { type: "string", multiple: true },
  "model-id": { type: "string" },
  uri: { type: "string" },
  nonce: { type: "string" },
  "model-hash": { type: "string" },
  "circuit-hash": { type: "string" },
  proof: { type: "string" },
  settings: { type: "string" },
  vk: { type: "string" },
  srs: { type: "string" },
  onnx: { type: "string" },
  compiled: { type: "string" },
  verify: { type: "boolean", default: true },
  evm: { type: "boolean" },
  verifier: { type: "string" },
  help: { type: "boolean", short: "h" },
} as const;

type Args = ReturnType<
  typeof parseArgs<{ options: typeof options; allowPositionals: true }>
>["values"];

export async function run(argv: string[], io: Io): Promise<number> {
  let parsed;
  try {
    // allowNegative: --no-verify sets verify to false.
    parsed = parseArgs({
      args: argv,
      options,
      allowPositionals: true,
      allowNegative: true,
    });
  } catch (error) {
    io.err(`${(error as Error).message}\n\n${HELP}`);
    return EXIT.usage;
  }
  const { values, positionals } = parsed;
  const [command, target] = positionals;
  if (values.help || !command) {
    io.out(HELP);
    return values.help ? EXIT.ok : EXIT.usage;
  }

  try {
    if (!target)
      throw new UsageError(
        `${command}: missing ${command === "check" ? "<pack.json>" : "<dir>"}`,
      );
    const path = (p: string) => (isAbsolute(p) ? p : resolve(io.cwd, p));
    switch (command) {
      case "envelope":
        return envelopeCommand(path(target), values, io, path);
      case "verify":
        return await verifyCommand(path(target), values, io, path);
      case "calldata":
        return await calldataCommand(path(target), values, io, path);
      case "vectors":
        return await vectorsCommand(path(target), values, io, path);
      case "check":
        return checkCommand(path(target), values, io);
      case "simulate":
        return await simulateCommand(path(target), values, io, path);
      default:
        throw new UsageError(`Unknown command "${command}". Run with --help.`);
    }
  } catch (error) {
    if (error instanceof UsageError || error instanceof EzklFileError) {
      io.err(`${error.message}\n`);
      return EXIT.usage;
    }
    // EZKL files that don't follow the kit's rules (e.g. input not hashed).
    if (error instanceof Error && error.name === "ZodError") {
      io.err(`The input does not fit the kit's rules:\n${error.message}\n`);
      return EXIT.usage;
    }
    if (error instanceof Error) {
      io.err(`${error.message}\n`);
      return EXIT.usage;
    }
    throw error;
  }
}

// --- Inputs ------------------------------------------------------------------

type Resolve = (path: string) => string;

function paths(dir: string, values: Args, path: Resolve) {
  const overrides: Partial<Record<EzklRole, string>> = {};
  const flags: Record<EzklRole, string | undefined> = {
    proof: values.proof,
    settings: values.settings,
    vk: values.vk,
    srs: values.srs,
    onnx: values.onnx,
    compiledCircuit: values.compiled,
    verifier: values.verifier,
  };
  for (const [role, value] of Object.entries(flags))
    if (value) overrides[role as EzklRole] = path(value);
  return resolveEzklPaths(dir, overrides);
}

function randomNonce(): `0x${string}` {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `0x${Buffer.from(bytes).toString("hex")}`;
}

/** The envelope, built exactly as the Home screen builds it (K4, K6). */
function loadEnvelope(dir: string, values: Args, path: Resolve) {
  const files = readEzklFiles(paths(dir, values, path));
  const modelHash = values["model-hash"];
  const circuitHash = values["circuit-hash"];
  if (!files.onnx && !modelHash)
    throw new UsageError(
      `Missing ${EZKL_FILE_NAMES.onnx}: it gives modelHash. Add it to the folder, pass --onnx <path>, or pass --model-hash <bytes32>.`,
    );
  if (!files.compiledCircuit && !circuitHash)
    throw new UsageError(
      `Missing ${EZKL_FILE_NAMES.compiledCircuit}: it gives circuitHash. Add it, pass --compiled <path>, or pass --circuit-hash <bytes32>.`,
    );
  const randomNonceUsed = !values.nonce;
  const envelope = buildEzklEnvelope(
    {
      ...files,
      onnx: files.onnx ?? new Uint8Array(),
      compiledCircuit: files.compiledCircuit ?? new Uint8Array(),
    },
    {
      modelId: values["model-id"] ?? "1",
      uri: values.uri ?? "urn:example:model",
      nonce: (values.nonce as `0x${string}` | undefined) ?? randomNonce(),
    },
  );
  // Hashes given on the command line win over (absent) files.
  if (modelHash) envelope.model.modelHash = modelHash as `0x${string}`;
  if (circuitHash) envelope.model.circuitHash = circuitHash as `0x${string}`;
  return { envelope, randomNonceUsed };
}

function loadScenario(values: Args, path: Resolve): Scenario {
  if (!values.scenario) return defaultScenario;
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path(values.scenario), "utf8"));
  } catch {
    throw new UsageError(
      `--scenario: cannot read JSON from ${values.scenario}`,
    );
  }
  const result = scenarioSchema.safeParse(json);
  if (!result.success)
    throw new UsageError(
      `--scenario: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  return result.data;
}

function loadChoices(values: Args): MappingChoices {
  const choices: Record<string, string> = { ...DEFAULT_MAPPING_CHOICES };
  for (const pair of values.choice ?? []) {
    const [key, value] = pair.split("=");
    if (!key || !value)
      throw new UsageError(`--choice: expected key=value, got "${pair}"`);
    choices[key] = value;
  }
  const result = mappingChoicesSchema.strict().safeParse(choices);
  if (!result.success)
    throw new UsageError(
      `--choice: ${result.error.issues.map((i) => `${i.path.join(".") || "(choices)"}: ${i.message}`).join("; ")}`,
    );
  return result.data;
}

function verifierFor(dir: string, values: Args, path: Resolve) {
  const p = paths(dir, values, path);
  try {
    statSync(p.srs);
  } catch {
    throw new UsageError(
      `Missing ${EZKL_FILE_NAMES.srs}: verification needs the SRS. Add it, or pass --srs <path>.`,
    );
  }
  return nodeVerifier({ vk: p.vk, settings: p.settings, srs: p.srs });
}

/** Verification result, or undefined when the engine could not check. */
async function verifyEnvelope(
  envelope: Envelope,
  dir: string,
  values: Args,
  path: Resolve,
) {
  const verification = await verifierFor(
    dir,
    values,
    path,
  )(envelope.proof, envelope.model.vkHash);
  return verification ?? undefined;
}

const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const nonceNote = (random: boolean) =>
  random ? "nonce: random (pass --nonce to reproduce)\n" : "";

// --- Commands ----------------------------------------------------------------

function envelopeCommand(dir: string, values: Args, io: Io, path: Resolve) {
  const { envelope, randomNonceUsed } = loadEnvelope(dir, values, path);
  if (values.json) {
    io.out(json(envelope));
    return EXIT.ok;
  }
  const { model, inference, proof, backend } = envelope;
  const output = decodeEzklOutput(inference.output, backend.outputScale);
  io.out(
    [
      `EZKL ${backend.version}, output scale 2^${backend.outputScale}`,
      `modelId          ${model.modelId}`,
      `modelHash        ${model.modelHash}`,
      `circuitHash      ${model.circuitHash}`,
      `vkHash           ${model.vkHash}`,
      `proofSystemId    ${model.proofSystemId}`,
      `uri              ${model.uri}`,
      `nonce            ${inference.nonce}`,
      `inputCommitment  ${inference.inputCommitment}`,
      `output           ${output ? output.join(", ") : inference.output}`,
      `proof            ${(proof.bytes.length - 2) / 2} bytes, ${proof.instances.length} public instances`,
      "",
    ].join("\n") + nonceNote(randomNonceUsed),
  );
  return EXIT.ok;
}

/** The Solidity verifier's answer for this envelope (decision E5). */
async function verifyInEvm(
  envelope: Envelope,
  dir: string,
  values: Args,
  path: Resolve,
) {
  const file = paths(dir, values, path).verifier;
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    throw new UsageError(
      `Missing ${EZKL_FILE_NAMES.verifier}: --evm needs the compiled Solidity verifier. Pass --verifier <path>.`,
    );
  }
  let bytecode;
  try {
    bytecode = parseVerifierBytecode(text);
  } catch (error) {
    throw new UsageError(`${file}: ${(error as Error).message}`);
  }
  return evmVerify(bytecode, envelope.proof);
}

async function verifyCommand(dir: string, values: Args, io: Io, path: Resolve) {
  const { envelope } = loadEnvelope(dir, values, path);
  const verification = await verifyEnvelope(envelope, dir, values, path);
  if (!verification)
    throw new UsageError(
      "EZKL could not check this proof (not a rejection: the input could not be read).",
    );
  const result = erc7992Adapter(
    envelope,
    loadScenario(values, path),
    verification,
  );
  const evm: EvmVerification | undefined = values.evm
    ? await verifyInEvm(envelope, dir, values, path)
    : undefined;
  // The two verifiers judge the same proof: a disagreement is itself a finding.
  const agree = evm === undefined || evm.accepted === verification.proofValid;
  const verified = result.outcome.pass && agree;

  if (values.json) {
    io.out(
      json({
        verification: {
          proofValid: verification.proofValid,
          vkMatches: verification.vkMatches,
        },
        checks: result.checks.map(({ id, status, message }) => ({
          id,
          status,
          message,
        })),
        outcome: result.outcome,
        ...(evm && {
          evm: {
            accepted: evm.accepted,
            reverted: evm.reverted,
            gasUsed: evm.gasUsed.toString(),
            codeSize: evm.codeSize,
            maxCodeSize: MAX_CONTRACT_SIZE,
            hardfork: EVM_HARDFORK,
          },
          verifiersAgree: agree,
        }),
      }),
    );
    return verified ? EXIT.ok : EXIT.failed;
  }

  const line = (status: string, text: string) =>
    io.out(`${status.toUpperCase().padEnd(4)}  ${text}\n`);
  for (const check of result.checks) line(check.status, check.message);
  if (evm) {
    const n = (x: number | bigint) => x.toLocaleString("en-US");
    line(
      evm.accepted ? "pass" : "fail",
      `Solidity verifier in the EVM (${EVM_HARDFORK}): ${evm.accepted ? "accepted" : evm.reverted ? "reverted" : "returned false"}, ${n(evm.gasUsed)} gas`,
    );
    line(
      evm.codeSize <= MAX_CONTRACT_SIZE ? "pass" : "warn",
      `Verifier contract: ${n(evm.codeSize)} bytes (EIP-170 limit ${n(MAX_CONTRACT_SIZE)})`,
    );
    if (!agree)
      line("fail", "The WASM and Solidity verifiers DISAGREE about this proof");
  }
  io.out(
    verified
      ? "\nVerified: ERC-7992 verifyInference would accept this inference.\n"
      : !agree
        ? "\nNot verified: the two verifiers disagree.\n"
        : `\nNot verified: ERC-7992 verifyInference reverts with ${result.outcome.revert?.error}.\n`,
  );
  return verified ? EXIT.ok : EXIT.failed;
}

async function calldataCommand(
  dir: string,
  values: Args,
  io: Io,
  path: Resolve,
) {
  const { envelope, randomNonceUsed } = loadEnvelope(dir, values, path);
  const scenario = loadScenario(values, path);
  const choices = loadChoices(values);
  const verification: ProofVerification | undefined = values.verify
    ? await verifyEnvelope(envelope, dir, values, path)
    : undefined;
  const results = Object.fromEntries(
    Object.entries(ADAPTERS).map(([standard, adapter]) => [
      standard,
      adapter(envelope, scenario, verification, choices),
    ]),
  ) as Record<StandardId, AdapterResult>;

  if (values.json) {
    io.out(
      json({
        verified: verification !== undefined,
        // The inputs, so it is clear what the calldata was built from (and a
        // starting point for writing your own --scenario file).
        scenario,
        mappingChoices: choices,
        standards: Object.fromEntries(
          Object.entries(results).map(([standard, r]) => [
            standard,
            {
              pin: { commit: r.pin.commit, url: r.pin.url },
              outcome: r.outcome,
              calls: r.calls,
              records: r.records.map(({ name, type, value }) => ({
                name,
                type,
                value,
              })),
            },
          ]),
        ),
      }),
    );
    return EXIT.ok;
  }
  for (const [standard, r] of Object.entries(results)) {
    io.out(
      `\n${r.pin.title} (pinned ${r.pin.commit.slice(0, 8)}): ${r.outcome.value}${r.outcome.revert ? ` ${r.outcome.revert.error}` : ""}\n`,
    );
    for (const call of r.calls) {
      io.out(
        `  ${call.contract}\n  to ${call.to}\n  ${call.signature}\n  ${call.calldata}\n\n`,
      );
    }
    if (!r.calls.length) io.out(`  (no call for ${standard})\n`);
  }
  if (!values.verify)
    io.out(
      "\nProof not verified (--no-verify): outcomes assume it is valid.\n",
    );
  io.out(nonceNote(randomNonceUsed));
  return EXIT.ok;
}

async function vectorsCommand(
  dir: string,
  values: Args,
  io: Io,
  path: Resolve,
) {
  const { envelope, randomNonceUsed } = loadEnvelope(dir, values, path);
  const pack = await buildVectorPack(
    { envelope, scenario: loadScenario(values, path) },
    loadChoices(values),
    verifierFor(dir, values, path),
  );
  const text = serializeVectorPack(pack);
  if (values.out) {
    writeFileSync(path(values.out), text);
    io.err(
      `Wrote ${pack.cases.length} cases to ${values.out}\n${nonceNote(randomNonceUsed)}`,
    );
  } else {
    io.out(text);
    if (randomNonceUsed) io.err(nonceNote(true));
  }
  return EXIT.ok;
}

function checkCommand(file: string, values: Args, io: Io) {
  let size: number;
  try {
    size = statSync(file).size;
  } catch {
    throw new UsageError(`No such file: ${file}`);
  }
  if (size > MAX_PACK_BYTES)
    throw new UsageError(`${file} is larger than 20 MB: not a vector pack.`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new UsageError(`${file} is not JSON.`);
  }
  const parsed = vectorPackSchema.safeParse(raw);
  if (!parsed.success)
    throw new UsageError(
      `${file} is not a valid vector pack:\n${parsed.error.issues
        .slice(0, 5)
        .map((i) => `  ${i.path.join(".") || "(file)"}: ${i.message}`)
        .join("\n")}`,
    );
  const check = checkVectorPack(parsed.data);
  const total = check.cases.length;
  const ok = check.matching === total;

  if (values.json) {
    io.out(json(check));
    return ok ? EXIT.ok : EXIT.failed;
  }
  io.out(
    ok
      ? `All ${total} cases match.\n`
      : `${total - check.matching} of ${total} cases differ.\n`,
  );
  io.out(
    "Proofs are not re-verified: each case reuses the verification result recorded in the pack.\n",
  );
  for (const c of check.cases) {
    for (const [standard, s] of Object.entries(c.standards)) {
      if (s.pinChanged)
        io.out(
          `Note: the pack expects ${standard} at ${s.pinChanged.pack.slice(0, 8)}; the kit follows ${s.pinChanged.kit.slice(0, 8)}.\n`,
        );
    }
    break; // pins are per pack: the first case says it for all
  }
  for (const c of check.cases.filter((c) => !c.matches)) {
    io.out(`\n${c.title}\n`);
    for (const [standard, s] of Object.entries(c.standards)) {
      for (const diff of s.diffs) {
        const view = diffValues(diff.expected, diff.actual);
        // Changed parts in [brackets]: readable in any terminal or log.
        const show = (segments: typeof view.expected) =>
          segments
            .map((seg) => (seg.changed ? `[${seg.text}]` : seg.text))
            .join("");
        io.out(
          `  ${standard} ${diff.what}: ${view.summary}\n    pack ${show(view.expected)}\n    kit  ${show(view.actual)}\n`,
        );
      }
    }
  }
  return ok ? EXIT.ok : EXIT.failed;
}

/** Step F: every standard's calls against the kit's reference contracts. */
async function simulateCommand(
  dir: string,
  values: Args,
  io: Io,
  path: Resolve,
) {
  const { envelope, randomNonceUsed } = loadEnvelope(dir, values, path);
  const verification = await verifyEnvelope(envelope, dir, values, path);
  if (!verification)
    throw new UsageError(
      "EZKL could not check this proof, so there is nothing to predict with.",
    );
  const file = paths(dir, values, path).verifier;
  let halo2Bytecode;
  try {
    halo2Bytecode = parseVerifierBytecode(readFileSync(file, "utf8"));
  } catch {
    throw new UsageError(
      `simulate needs the compiled Solidity verifier (${EZKL_FILE_NAMES.verifier}). Pass --verifier <path>.`,
    );
  }
  const run = await dryRun({
    envelope,
    scenario: loadScenario(values, path),
    choices: loadChoices(values),
    verification: {
      proofValid: verification.proofValid,
      vkMatches: verification.vkMatches,
    },
    halo2Bytecode,
  });
  const ok = allMatch(run);

  if (values.json) {
    // bigint (gas) is not JSON: written as a decimal string.
    io.out(
      JSON.stringify(
        { allMatch: ok, standards: run },
        (_key, value) => (typeof value === "bigint" ? value.toString() : value),
        2,
      ) + "\n",
    );
    return ok ? EXIT.ok : EXIT.failed;
  }
  for (const [standard, s] of Object.entries(run)) {
    io.out(`\n${standard}\n`);
    if (s.status === "not-simulated") {
      io.out(`  not simulated: ${s.reason}\n`);
      continue;
    }
    for (const call of s.calls) {
      const what =
        call.execution.kind === "success"
          ? "succeeded"
          : `reverted ${call.execution.data}`;
      io.out(
        `  ${call.matches ? "PASS" : "FAIL"}  ${call.extra ? "(extra) " : ""}${call.signature}: ${what}, ${call.execution.gasUsed.toLocaleString("en-US")} gas\n`,
      );
      if (call.difference) io.out(`        ${call.difference}\n`);
    }
  }
  io.out(
    ok
      ? "\nEvery executed call behaved as the adapters predicted.\n"
      : "\nSome executed calls differ from the predictions.\n",
  );
  io.out(nonceNote(randomNonceUsed));
  return ok ? EXIT.ok : EXIT.failed;
}
