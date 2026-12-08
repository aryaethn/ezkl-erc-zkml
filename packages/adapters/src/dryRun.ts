import { createCustomCommon, Hardfork, Mainnet } from "@ethereumjs/common";
import { createEVM, type EVM, type EVMResult } from "@ethereumjs/evm";
import {
  createAddressFromString,
  type Address as EvmAddress,
} from "@ethereumjs/util";
import {
  bytesToHex,
  decodeEventLog,
  decodeFunctionResult,
  encodeErrorResult,
  encodeFunctionData,
  hexToBytes,
  keccak256,
  stringToHex,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import { ADAPTERS } from "./adapters/index.ts";
import type {
  AdapterCall,
  AdapterResult,
  ProofVerification,
} from "./adapters/types.ts";
import { CONTRACTS } from "./contracts/compiled.ts";
import type { Envelope } from "./envelope.ts";
import {
  DEFAULT_MAPPING_CHOICES,
  type MappingChoices,
} from "./mappingChoices.ts";
import type { Scenario } from "./scenario.ts";
import type { StandardId } from "./specs.ts";

// Dry runs (v1 step F). For each standard: build its world on a FRESH
// in-memory chain (kit reference contracts placed at the Scenario's own
// addresses, decision F4), send the adapter's EXACT calldata, and compare what
// happens with what the adapter predicted: success and return values, or the
// exact revert data. Where a call changes state, a read-back checks it.

export type Prediction =
  | { kind: "success"; returns?: Record<string, string> }
  | { kind: "revert"; data: Hex };

export type Execution =
  | { kind: "success"; returns?: Record<string, string>; gasUsed: bigint }
  | { kind: "revert"; data: Hex; gasUsed: bigint };

export type CallRun = {
  contract: string;
  signature: string;
  /** Not one of the adapter's calls: a read-back or the settlement path. */
  extra?: boolean;
  prediction: Prediction;
  execution: Execution;
  matches: boolean;
  /** In words, when it does not match. */
  difference?: string;
};

export type StandardRun =
  | { status: "ran"; calls: CallRun[] }
  | { status: "not-simulated"; reason: string };

export type DryRun = Record<StandardId, StandardRun>;

export type DryRunInput = {
  envelope: Envelope;
  scenario: Scenario;
  choices?: MappingChoices;
  /**
   * The real verification result: required, because the chain checks the
   * real proof, so the prediction must be made with it too.
   */
  verification: ProofVerification;
  /** Creation bytecode of EZKL's Halo2 verifier for this proof's key. */
  halo2Bytecode: Hex;
  /** Gas the ERC-7992 verifier gives one Halo2 check (default HALO2_GAS_BUDGET). */
  halo2GasBudget?: bigint;
};

/**
 * Default gas budget for one Halo2 check in the ERC-7992 reference verifier:
 * about 5x the example verifier's cost (572,515), so any EZKL verifier small
 * enough to deploy fits. A real deployment sets it from its own verifier's
 * measured cost, at least 10% over. Below the cost, a valid proof's check
 * cannot finish and verifyInference reverts with VerificationIncomplete().
 */
export const HALO2_GAS_BUDGET = 3_000_000n;

const GAS_LIMIT = 30_000_000n;
// Fixed, recognisable actors and helper contracts (not in the Scenario).
const DEPLOYER: Address = "0x0000000000000000000000000000000000000ddd";
const MODEL_OWNER: Address = "0x7992000000000000000000000000000000000aaa";
const AGENT_OWNER: Address = "0x8004000000000000000000000000000000000aaa";
const IDENTITY_REGISTRY: Address = "0x8004000000000000000000000000000000000ddd";
const CLIENT: Address = "0x8183000000000000000000000000000000000aaa";
const PROVIDER: Address = "0x8183000000000000000000000000000000000bbb";
const TREASURY: Address = "0x8183000000000000000000000000000000000eee";
const TOKEN: Address = "0x8183000000000000000000000000000000000ddd";
const BUDGET = 100n * 10n ** 18n;
/** The dry run creates jobs 1..jobId to reach the Scenario's jobId. */
const MAX_JOB_ID = 64n;
/** Stands for "no verifier contract holds the claimed key". */
const UNKNOWN_KEY: Hex = keccak256(
  stringToHex("ezkl-erc-zkml: no verifier for this key"),
);

type Contract = keyof typeof CONTRACTS;
type Read = (result: EVMResult) => Record<string, string>;

const addr = (a: Address): EvmAddress => createAddressFromString(a);

/** One standard's chain: a fresh EVM, with the Scenario's chain id and time. */
class World {
  // Plain fields, not constructor "parameter properties": those are not
  // erasable syntax, which Node's type stripping (the CLI) and the web app's
  // erasableSyntaxOnly setting both reject.
  readonly evm: EVM;
  readonly timestamp: bigint;
  private readonly block: Parameters<EVM["runCall"]>[0]["block"];

  private constructor(
    evm: EVM,
    timestamp: bigint,
    block: Parameters<EVM["runCall"]>[0]["block"],
  ) {
    this.evm = evm;
    this.timestamp = timestamp;
    this.block = block;
  }

  static async create(chainId: number, timestamp: bigint): Promise<World> {
    const common = createCustomCommon({ chainId }, Mainnet, {
      // Cancun: the reference contracts use transient storage (ERC-8183).
      hardfork: Hardfork.Cancun,
    });
    const evm = await createEVM({ common, allowUnlimitedContractSize: true });
    return new World(evm, timestamp, {
      header: {
        number: 1n,
        coinbase: addr(DEPLOYER),
        timestamp,
        difficulty: 0n,
        prevRandao: new Uint8Array(32),
        gasLimit: GAS_LIMIT,
        baseFeePerGas: 0n,
        getBlobGasPrice: () => 0n,
      },
    });
  }

  call(to: Address, data: Hex, caller: Address = DEPLOYER) {
    return this.evm.runCall({
      to: addr(to),
      caller: addr(caller),
      origin: addr(caller),
      data: hexToBytes(data),
      gasLimit: GAS_LIMIT,
      block: this.block,
      skipBalance: true,
    });
  }

  /** Runtime code straight at an address: no constructor runs (F4). */
  async place(name: Contract, at: Address) {
    await this.evm.stateManager.putCode(
      addr(at),
      hexToBytes(CONTRACTS[name].deployedBytecode as Hex),
    );
  }

  /** A setup call that must succeed (initialize, register, fund, ...). */
  async setup(
    name: Contract,
    at: Address,
    functionName: string,
    args: unknown[],
    caller?: Address,
  ) {
    const result = await this.call(
      at,
      encode(name, functionName, args),
      caller,
    );
    if (result.execResult.exceptionError)
      throw new Error(`Dry-run setup failed: ${name}.${functionName} reverted`);
    return result;
  }

  /** Deploys EZKL's Halo2 verifier normally (it has no immutables to lose). */
  async deploy(creation: Hex): Promise<Address> {
    const result = await this.evm.runCall({
      caller: addr(DEPLOYER),
      data: hexToBytes(creation),
      gasLimit: GAS_LIMIT,
      block: this.block,
      skipBalance: true,
    });
    if (result.execResult.exceptionError || !result.createdAddress)
      throw new Error(
        "Dry-run setup failed: the Halo2 verifier could not be deployed",
      );
    return result.createdAddress.toString() as Address;
  }

  /** Runs `fn` on a snapshot of the current state, then throws the changes away. */
  async isolated<T>(fn: () => Promise<T>): Promise<T> {
    await this.evm.stateManager.checkpoint();
    try {
      return await fn();
    } finally {
      await this.evm.stateManager.revert();
    }
  }
}

const encode = (name: Contract, functionName: string, args: unknown[]): Hex =>
  encodeFunctionData({ abi: CONTRACTS[name].abi as Abi, functionName, args });

/** Reads named return values. */
const returnsOf =
  (name: Contract, functionName: string, names: readonly string[]): Read =>
  (result) => {
    const decoded = decodeFunctionResult({
      abi: CONTRACTS[name].abi as Abi,
      functionName,
      data: bytesToHex(result.execResult.returnValue),
    });
    const values = Array.isArray(decoded) ? decoded : [decoded];
    return Object.fromEntries(names.map((n, i) => [n, String(values[i])]));
  };

/** Sends a call and compares it with the prediction. */
async function runCall(
  world: World,
  call: Pick<AdapterCall, "contract" | "signature" | "to" | "calldata">,
  prediction: Prediction,
  read: Read | null,
  caller?: Address,
  extra = false,
): Promise<CallRun> {
  const result = await world.call(call.to, call.calldata, caller);
  const { exceptionError, returnValue, executionGasUsed } = result.execResult;
  const execution: Execution = exceptionError
    ? {
        kind: "revert",
        data: bytesToHex(returnValue),
        gasUsed: executionGasUsed,
      }
    : { kind: "success", returns: read?.(result), gasUsed: executionGasUsed };
  const difference = compare(prediction, execution);
  return {
    contract: call.contract,
    signature: call.signature,
    ...(extra && { extra }),
    prediction,
    execution,
    matches: difference === undefined,
    difference,
  };
}

function compare(p: Prediction, e: Execution): string | undefined {
  if (p.kind === "revert" && e.kind === "revert")
    return p.data === e.data
      ? undefined
      : `reverted with ${e.data}, predicted ${p.data}`;
  if (p.kind === "revert")
    return `succeeded, predicted a revert with ${p.data}`;
  if (e.kind === "revert")
    return `reverted with ${e.data === "0x" ? "no data" : e.data}, predicted success`;
  for (const [name, value] of Object.entries(p.returns ?? {}))
    if (e.returns?.[name] !== value)
      return `${name} = ${e.returns?.[name]}, predicted ${value}`;
  return undefined;
}

const record = (result: AdapterResult, name: string) =>
  result.records.find((r) => r.name === name)?.value;
const arg = (call: AdapterCall, name: string) =>
  call.args.find((a) => a.name === name)!.value;
const outcomePrediction = (result: AdapterResult): Prediction =>
  result.outcome.revert
    ? { kind: "revert", data: result.outcome.revert.data }
    : { kind: "success" };

// --- Worlds ----------------------------------------------------------------------

/** ERC-7992: registry, verifier, and EZKL's Halo2 verifier. */
async function build7992(world: World, input: DryRunInput, register: boolean) {
  const { envelope, scenario, verification } = input;
  const registry = scenario.contracts.erc7992Registry;
  const verifier = scenario.contracts.erc7992Verifier;
  const halo2 = await world.deploy(input.halo2Bytecode);
  await world.place("ZKMLRegistry", registry);
  await world.place("ZKMLVerifier", verifier);
  await world.setup("ZKMLRegistry", registry, "initialize", [
    BigInt(envelope.model.modelId),
  ]);
  // The Halo2 verifier holds the REAL key: register it under the claimed
  // vkHash only if that hash is the real key's (what the WASM check found).
  const key = verification.vkMatches ? envelope.model.vkHash : UNKNOWN_KEY;
  await world.setup("ZKMLVerifier", verifier, "initialize", [
    registry,
    key,
    halo2,
    input.halo2GasBudget ?? HALO2_GAS_BUDGET,
  ]);
  if (register) {
    const { modelHash, circuitHash, vkHash, proofSystemId, uri } =
      envelope.model;
    await world.setup(
      "ZKMLRegistry",
      registry,
      "registerModel",
      [{ modelHash, circuitHash, vkHash, proofSystemId, uri }],
      MODEL_OWNER,
    );
    await deprecateIfAsked(world, input);
  }
}

async function deprecateIfAsked(
  world: World,
  { envelope, scenario }: DryRunInput,
) {
  if (scenario.modelDeprecated)
    await world.setup(
      "ZKMLRegistry",
      scenario.contracts.erc7992Registry,
      "deprecateModel",
      [BigInt(envelope.model.modelId)],
      MODEL_OWNER,
    );
}

/** ERC-8274 on top of ERC-7992: the bridge and the reference AgentVerifier. */
async function build8274(
  world: World,
  input: DryRunInput,
  result8274: AdapterResult,
) {
  await build7992(world, input, true);
  const { scenario, envelope } = input;
  const bridge = scenario.contracts.erc8274ProofVerifier;
  const agent = scenario.contracts.erc8274AgentVerifier;
  const [agentCall, bridgeCall] = result8274.calls;
  await world.place("EzklProofVerifier", bridge);
  await world.place("AgentVerifier", agent);
  await world.setup("EzklProofVerifier", bridge, "initialize", [
    envelope.model.vkHash,
  ]);
  await world.setup("AgentVerifier", agent, "initialize", [
    bridge,
    arg(bridgeCall!, "metadata"),
    [arg(agentCall!, "agentId")],
  ]);
}

// --- The four standards ------------------------------------------------------------

async function run7992(
  world: World,
  input: DryRunInput,
  result: AdapterResult,
): Promise<StandardRun> {
  await build7992(world, input, false);
  const [register, verify] = result.calls;
  const calls = [
    // The adapter's registerModel, sent by the model's owner.
    await runCall(
      world,
      register!,
      { kind: "success", returns: { modelId: input.envelope.model.modelId } },
      returnsOf("ZKMLRegistry", "registerModel", ["modelId"]),
      MODEL_OWNER,
    ),
  ];
  await deprecateIfAsked(world, input);
  calls.push(await runCall(world, verify!, outcomePrediction(result), null));
  return { status: "ran", calls };
}

async function run8274(
  world: World,
  input: DryRunInput,
  result: AdapterResult,
): Promise<StandardRun> {
  await build8274(world, input, result);
  const [agentCall, bridgeCall] = result.calls;
  const reverts = result.outcome.value === "reverts";
  const valid = String(result.outcome.value === "valid");
  // Each call on its own snapshot: AgentVerifier marks a task as used.
  const calls = [
    await world.isolated(() =>
      runCall(
        world,
        agentCall!,
        reverts
          ? outcomePrediction(result)
          : {
              kind: "success",
              returns: {
                valid,
                verificationDigest: record(result, "verificationDigest")!,
              },
            },
        returnsOf("AgentVerifier", "verify", ["valid", "verificationDigest"]),
      ),
    ),
    await world.isolated(() =>
      runCall(
        world,
        bridgeCall!,
        reverts
          ? outcomePrediction(result)
          : { kind: "success", returns: { valid } },
        returnsOf("EzklProofVerifier", "verify", ["valid"]),
        input.scenario.contracts.erc8274AgentVerifier,
      ),
    ),
  ];
  return { status: "ran", calls };
}

async function run8004(
  world: World,
  input: DryRunInput,
  result: AdapterResult,
): Promise<StandardRun> {
  const { scenario } = input;
  const registry = scenario.contracts.erc8004ValidationRegistry;
  await world.place("IdentityRegistry", IDENTITY_REGISTRY);
  await world.setup("IdentityRegistry", IDENTITY_REGISTRY, "initialize", [
    BigInt(scenario.agentId),
  ]);
  await world.setup(
    "IdentityRegistry",
    IDENTITY_REGISTRY,
    "register",
    ["ipfs://dry-run-agent"],
    AGENT_OWNER,
  );
  await world.place("ValidationRegistry", registry);
  await world.setup("ValidationRegistry", registry, "initialize", [
    IDENTITY_REGISTRY,
  ]);

  const [request, response] = result.calls;
  const requestHash = arg(request!, "requestHash") as Hex;
  return {
    status: "ran",
    calls: [
      // "MUST be called by the owner or operator of agentId"
      await runCall(world, request!, { kind: "success" }, null, AGENT_OWNER),
      // "MUST be called by the validatorAddress specified in the original request"
      await runCall(
        world,
        response!,
        { kind: "success" },
        null,
        scenario.validator,
      ),
      // Read back what the registry stored.
      await runCall(
        world,
        {
          contract: "Validation Registry (read back)",
          signature: "getValidationStatus(bytes32)",
          to: registry,
          calldata: encode("ValidationRegistry", "getValidationStatus", [
            requestHash,
          ]),
        },
        {
          kind: "success",
          returns: {
            validatorAddress: scenario.validator,
            agentId: scenario.agentId,
            response: arg(response!, "response"),
            responseHash: arg(response!, "responseHash"),
            tag: arg(response!, "tag"),
          },
        },
        returnsOf("ValidationRegistry", "getValidationStatus", [
          "validatorAddress",
          "agentId",
          "response",
          "responseHash",
          "tag",
        ]),
        undefined,
        true,
      ),
    ],
  };
}

async function run8183(
  world: World,
  input: DryRunInput,
  result: AdapterResult,
  result8274: AdapterResult,
  settlePath: boolean,
): Promise<StandardRun> {
  const { scenario } = input;
  const jobId = BigInt(scenario.jobId);
  if (jobId < 1n || jobId > MAX_JOB_ID)
    return {
      status: "not-simulated",
      reason: `the dry run creates jobs 1 to jobId, so jobId must be 1 to ${MAX_JOB_ID}`,
    };
  const commerce = scenario.contracts.erc8183Commerce;
  const evaluator = scenario.contracts.erc8183Evaluator;

  if (settlePath) {
    await build8274(world, input, result8274);
    await world.place("ProofEvaluator", evaluator);
    await world.setup("ProofEvaluator", evaluator, "initialize", [
      scenario.contracts.erc8274AgentVerifier,
      commerce,
    ]);
  }
  await world.place("TestToken", TOKEN);
  await world.setup("TestToken", TOKEN, "initialize", []);
  await world.place("AgenticCommerce", commerce);
  await world.setup("AgenticCommerce", commerce, "initialize", [
    TOKEN,
    TREASURY,
  ]);
  // A job with the Scenario's jobId: Open -> budget -> Funded.
  for (let i = 1n; i <= jobId; i++)
    await world.setup(
      "AgenticCommerce",
      commerce,
      "createJob",
      [
        PROVIDER,
        evaluator,
        world.timestamp + 86_400n,
        "dry run",
        "0x0000000000000000000000000000000000000000",
      ],
      CLIENT,
    );
  await world.setup(
    "AgenticCommerce",
    commerce,
    "setBudget",
    [jobId, BUDGET, "0x"],
    PROVIDER,
  );
  await world.setup("TestToken", TOKEN, "mint", [CLIENT, BUDGET]);
  await world.setup("TestToken", TOKEN, "approve", [commerce, BUDGET], CLIENT);
  // The reference's fund(jobId, optParams): no expectedBudget (see AgenticCommerce.sol).
  await world.setup("AgenticCommerce", commerce, "fund", [jobId, "0x"], CLIENT);

  const [submit, complete] = result.calls;
  const readJob = {
    contract: "Agentic Commerce (read back)",
    signature: "getJob(uint256)",
    to: commerce,
    calldata: encode("AgenticCommerce", "getJob", [jobId]),
  };
  const jobStatus: Read = (r) => {
    const job = decodeFunctionResult({
      abi: CONTRACTS.AgenticCommerce.abi as Abi,
      functionName: "getJob",
      data: bytesToHex(r.execResult.returnValue),
    }) as { status: number };
    return {
      status: [
        "Open",
        "Funded",
        "Submitted",
        "Completed",
        "Rejected",
        "Expired",
      ][job.status]!,
    };
  };

  // The adapter's submit, by the provider: Funded -> Submitted.
  const calls = [
    await runCall(world, submit!, { kind: "success" }, null, PROVIDER),
  ];

  // The adapter's complete, sent as the evaluator, then the job read back.
  if (complete)
    calls.push(
      ...(await world.isolated(async () => [
        await runCall(world, complete, { kind: "success" }, null, evaluator),
        await runCall(
          world,
          readJob,
          { kind: "success", returns: { status: "Completed" } },
          jobStatus,
          undefined,
          true,
        ),
      ])),
    );

  // The whole settlement path (ERC-8274 "Layer 3"): ProofEvaluator.settle ->
  // AgentVerifier -> bridge -> ERC-7992 -> Halo2, then complete with the digest.
  if (settlePath) {
    const agentCall = result8274.calls[0]!;
    const digest = record(result8274, "verificationDigest") as Hex | undefined;
    const settle = {
      contract: "ProofEvaluator (ERC-8274 settlement, called by anyone)",
      signature: "settle(uint256,bytes32,bytes32,bytes32,bytes)",
      to: evaluator,
      calldata: encode("ProofEvaluator", "settle", [
        jobId,
        arg(agentCall, "agentId"),
        arg(agentCall, "inputHash"),
        arg(agentCall, "outputHash"),
        arg(agentCall, "proof"),
      ]),
    };
    const prediction: Prediction =
      result8274.outcome.value === "valid"
        ? { kind: "success", returns: { reason: digest! } }
        : result8274.outcome.value === "invalid"
          ? {
              kind: "revert",
              data: encodeErrorResult({
                abi: CONTRACTS.ProofEvaluator.abi as Abi,
                errorName: "PresentationRefused",
                args: [jobId, digest!],
              }),
            }
          : outcomePrediction(result8274);
    // On success, the reason the commerce contract recorded (JobCompleted).
    const reasonLogged: Read = (r): Record<string, string> => {
      for (const log of r.execResult.logs ?? []) {
        try {
          const event = decodeEventLog({
            abi: CONTRACTS.AgenticCommerce.abi as Abi,
            topics: log[1].map((t) => bytesToHex(t)) as [Hex, ...Hex[]],
            data: bytesToHex(log[2]),
          });
          if (event.eventName === "JobCompleted")
            return {
              reason: String((event.args as unknown as { reason: Hex }).reason),
            };
        } catch {
          // another contract's event
        }
      }
      return {};
    };
    calls.push(
      ...(await world.isolated(async () => [
        await runCall(world, settle, prediction, reasonLogged, CLIENT, true),
        ...(prediction.kind === "success"
          ? [
              await runCall(
                world,
                readJob,
                { kind: "success", returns: { status: "Completed" } },
                jobStatus,
                undefined,
                true,
              ),
            ]
          : []),
      ])),
    );
  }
  return { status: "ran", calls };
}

/**
 * Dry-runs every standard's calls. Each standard gets its own fresh chain, so
 * one standard's state changes (a used task, a stored record) never affect
 * another's.
 */
export async function dryRun(input: DryRunInput): Promise<DryRun> {
  const choices = input.choices ?? DEFAULT_MAPPING_CHOICES;
  const results = Object.fromEntries(
    Object.entries(ADAPTERS).map(([standard, adapter]) => [
      standard,
      adapter(input.envelope, input.scenario, input.verification, choices),
    ]),
  ) as Record<StandardId, AdapterResult>;

  const chain = /^eip155:(\d+)$/.exec(input.scenario.chain);
  const chainId = chain ? Number(chain[1]) : NaN;
  if (!Number.isSafeInteger(chainId)) {
    const reason = `${input.scenario.chain} is not an EVM chain id the dry run can use`;
    return Object.fromEntries(
      Object.keys(results).map((s) => [s, { status: "not-simulated", reason }]),
    ) as DryRun;
  }
  const fresh = () =>
    World.create(chainId, BigInt(input.scenario.blockTimestamp));
  // F6: the reference contracts implement the kit's default choices. Only the
  // ERC-8274 values depend on them (requestHash is just stored by ERC-8004).
  const defaults =
    choices.inputHash === DEFAULT_MAPPING_CHOICES.inputHash &&
    choices.outputHash === DEFAULT_MAPPING_CHOICES.outputHash;
  const notDefaults: StandardRun = {
    status: "not-simulated",
    reason:
      "the reference contracts follow the kit's default mapping choices (F6)",
  };

  return {
    erc7992: await run7992(await fresh(), input, results.erc7992),
    erc8274: defaults
      ? await run8274(await fresh(), input, results.erc8274)
      : notDefaults,
    erc8004: await run8004(await fresh(), input, results.erc8004),
    // With non-default choices, only the settlement path is skipped.
    erc8183: await run8183(
      await fresh(),
      input,
      results.erc8183,
      results.erc8274,
      defaults,
    ),
  };
}

/** True when every call that ran matched its prediction. */
export const allMatch = (run: DryRun) =>
  Object.values(run).every(
    (s) => s.status !== "ran" || s.calls.every((c) => c.matches),
  );
