import { createCustomCommon, Hardfork, Mainnet } from "@ethereumjs/common";
import { createEVM, type EVM } from "@ethereumjs/evm";
import {
  createAddressFromString,
  type Address as EvmAddress,
} from "@ethereumjs/util";
import {
  bytesToHex,
  decodeFunctionResult,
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
// exact revert data.

export type Prediction =
  | { kind: "success"; returns?: Record<string, string> }
  | { kind: "revert"; data: Hex };

export type Execution =
  | { kind: "success"; returns?: Record<string, string>; gasUsed: bigint }
  | { kind: "revert"; data: Hex; gasUsed: bigint };

export type CallRun = {
  contract: string;
  signature: string;
  prediction: Prediction;
  execution: Execution;
  matches: boolean;
  /** In words, when it does not match. */
  difference?: string;
};

export type StandardRun =
  | { status: "ran"; calls: CallRun[] }
  | { status: "not-simulated"; reason: string };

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
};

const GAS_LIMIT = 30_000_000n;
/** Who registers the model (any address works; this one is recognisable). */
const MODEL_OWNER: Address = "0x7992000000000000000000000000000000000aaa";
const DEPLOYER: Address = "0x0000000000000000000000000000000000000ddd";
/** Stands for "no verifier contract holds the claimed key". */
const UNKNOWN_KEY: Hex = keccak256(
  stringToHex("ezkl-erc-zkml: no verifier for this key"),
);

type Contract = keyof typeof CONTRACTS;

/** One standard's chain: a fresh EVM, with the Scenario's chain id and time. */
class World {
  private constructor(
    readonly evm: EVM,
    private readonly block: Parameters<EVM["runCall"]>[0]["block"],
  ) {}

  static async create(chainId: number, timestamp: bigint): Promise<World> {
    const common = createCustomCommon({ chainId }, Mainnet, {
      // Cancun: the reference contracts use transient storage (ERC-8183).
      hardfork: Hardfork.Cancun,
    });
    const evm = await createEVM({ common, allowUnlimitedContractSize: true });
    const block = {
      header: {
        number: 1n,
        coinbase: createAddressFromString(DEPLOYER),
        timestamp,
        difficulty: 0n,
        prevRandao: new Uint8Array(32),
        gasLimit: GAS_LIMIT,
        baseFeePerGas: 0n,
        getBlobGasPrice: () => 0n,
      },
    };
    return new World(evm, block);
  }

  async call(to: Address, data: Hex, caller: Address = DEPLOYER) {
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

  /** A setup call that must succeed (initialize, register, ...). */
  async setup(
    name: Contract,
    at: Address,
    functionName: string,
    args: unknown[],
    caller?: Address,
  ) {
    const result = await this.call(
      at,
      encodeFunctionData({
        abi: CONTRACTS[name].abi as Abi,
        functionName,
        args,
      }),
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
}

const addr = (a: Address): EvmAddress => createAddressFromString(a);

/** Runs one of the adapter's calls and compares it with the prediction. */
async function runCall(
  world: World,
  call: AdapterCall,
  prediction: Prediction,
  decode: {
    contract: Contract;
    functionName: string;
    names: readonly string[];
  } | null,
  caller?: Address,
): Promise<CallRun> {
  const result = await world.call(call.to, call.calldata, caller);
  const { exceptionError, returnValue, executionGasUsed } = result.execResult;
  let execution: Execution;
  if (exceptionError) {
    execution = {
      kind: "revert",
      data: bytesToHex(returnValue),
      gasUsed: executionGasUsed,
    };
  } else {
    let returns: Record<string, string> | undefined;
    if (decode) {
      const decoded = decodeFunctionResult({
        abi: CONTRACTS[decode.contract].abi as Abi,
        functionName: decode.functionName,
        data: bytesToHex(returnValue),
      });
      const values = Array.isArray(decoded) ? decoded : [decoded];
      returns = Object.fromEntries(
        decode.names.map((n, i) => [n, String(values[i])]),
      );
    }
    execution = { kind: "success", returns, gasUsed: executionGasUsed };
  }
  const difference = compare(prediction, execution);
  return {
    contract: call.contract,
    signature: call.signature,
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

// --- The four standards --------------------------------------------------------

/** ERC-7992's world: registry, verifier, and EZKL's Halo2 verifier. */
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
  ]);
  if (register) await registerModel(world, input);
}

async function registerModel(world: World, input: DryRunInput) {
  const { modelHash, circuitHash, vkHash, proofSystemId, uri } =
    input.envelope.model;
  await world.setup(
    "ZKMLRegistry",
    input.scenario.contracts.erc7992Registry,
    "registerModel",
    [{ modelHash, circuitHash, vkHash, proofSystemId, uri }],
    MODEL_OWNER,
  );
  await deprecateIfAsked(world, input);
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
      {
        contract: "ZKMLRegistry",
        functionName: "registerModel",
        names: ["modelId"],
      },
      MODEL_OWNER,
    ),
  ];
  await deprecateIfAsked(world, input);
  calls.push(
    await runCall(
      world,
      verify!,
      result.outcome.pass
        ? { kind: "success" }
        : { kind: "revert", data: result.outcome.revert!.data },
      null,
    ),
  );
  return { status: "ran", calls };
}

async function run8274(
  world: World,
  input: DryRunInput,
  result: AdapterResult,
): Promise<StandardRun> {
  await build7992(world, input, true);
  const { scenario, envelope } = input;
  const bridge = scenario.contracts.erc8274ProofVerifier;
  const agent = scenario.contracts.erc8274AgentVerifier;
  const [agentCall, bridgeCall] = result.calls;
  const arg = (call: AdapterCall, name: string) =>
    call.args.find((a) => a.name === name)!.value as Hex;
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

  const reverts = result.outcome.value === "reverts";
  const valid = String(result.outcome.value === "valid");
  const calls: CallRun[] = [];
  // Each call on its own snapshot: AgentVerifier marks a task as used.
  for (const [call, prediction, decode, caller] of [
    [
      agentCall!,
      reverts
        ? { kind: "revert", data: result.outcome.revert!.data }
        : {
            kind: "success",
            returns: {
              valid,
              verificationDigest: record(result, "verificationDigest")!,
            },
          },
      {
        contract: "AgentVerifier",
        functionName: "verify",
        names: ["valid", "verificationDigest"],
      },
      undefined,
    ],
    [
      bridgeCall!,
      reverts
        ? { kind: "revert", data: result.outcome.revert!.data }
        : { kind: "success", returns: { valid } },
      {
        contract: "EzklProofVerifier",
        functionName: "verify",
        names: ["valid"],
      },
      agent,
    ],
  ] as const) {
    await world.evm.stateManager.checkpoint();
    calls.push(
      await runCall(world, call, prediction as Prediction, decode, caller),
    );
    await world.evm.stateManager.revert();
  }
  return { status: "ran", calls };
}

/**
 * Dry-runs every standard's calls. Each standard gets its own fresh chain, so
 * one standard's state changes (a used task, a stored record) never affect
 * another's.
 */
export async function dryRun(
  input: DryRunInput,
): Promise<Record<StandardId, StandardRun>> {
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
    ) as Record<StandardId, StandardRun>;
  }
  const timestamp = BigInt(input.scenario.blockTimestamp);
  const fresh = () => World.create(chainId, timestamp);
  const defaults =
    choices.inputHash === DEFAULT_MAPPING_CHOICES.inputHash &&
    choices.outputHash === DEFAULT_MAPPING_CHOICES.outputHash;
  const notDefaults: StandardRun = {
    status: "not-simulated",
    reason:
      "the reference contracts follow the kit's default mapping choices (F6)",
  };
  const later: StandardRun = {
    status: "not-simulated",
    reason: "reference contracts come in step F.2",
  };

  return {
    erc7992: await run7992(await fresh(), input, results.erc7992),
    erc8274: defaults
      ? await run8274(await fresh(), input, results.erc8274)
      : notDefaults,
    erc8004: later,
    erc8183: later,
  };
}

// Re-exported for the UI and CLI: one place for the "is it a match" summary.
export const allMatch = (run: Record<StandardId, StandardRun>) =>
  Object.values(run).every(
    (s) => s.status !== "ran" || s.calls.every((c) => c.matches),
  );
