import { Common, Hardfork, Mainnet } from "@ethereumjs/common";
import { createEVM } from "@ethereumjs/evm";
import {
  bytesToHex,
  decodeFunctionResult,
  encodeFunctionData,
  hexToBytes,
  parseAbi,
  type Hex,
} from "viem";
import type { Envelope } from "./envelope.ts";

// Running EZKL's generated Solidity verifier in an EVM (v1 step E, E1 A).
// The same check a chain would do: deploy the verifier, call
// verifyProof(proof, instances), read the answer. Runs in the browser (in the
// verifier worker) and in Node (the CLI), so src/ is the right home: it has
// neither browser nor Node types.

/** The function EZKL's Halo2 verifier exposes (examples/.../Verifier.sol). */
export const EZKL_VERIFIER_ABI = parseAbi([
  "function verifyProof(bytes proof, uint256[] instances) returns (bool)",
]);

/** EIP-170: the largest runtime code a contract can have on Ethereum. */
export const MAX_CONTRACT_SIZE = 24_576;

/** The EVM version the example's verifier is compiled for (solc 0.8.21). */
export const EVM_HARDFORK = Hardfork.Shanghai;

export type EvmVerification = {
  /** verifyProof returned true. */
  accepted: boolean;
  /** The call reverted (EZKL's verifier reverts on an invalid proof). */
  reverted: boolean;
  /** Gas used by the verifyProof call itself: roughly what a chain charges. */
  gasUsed: bigint;
  /** Runtime size of the deployed verifier, to compare with EIP-170. */
  codeSize: number;
};

/**
 * Reads a compiled verifier file: 0x-hex text (solc --bin, like the example's
 * verifier.bin) or a Foundry / solc JSON artifact (bytecode.object or
 * evm.bytecode.object). Throws a readable message otherwise.
 */
export function parseVerifierBytecode(text: string): Hex {
  const trimmed = text.trim();
  let hex = trimmed;
  if (trimmed.startsWith("{")) {
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      throw new Error("The verifier file looks like JSON but does not parse");
    }
    const pick = (o: unknown, ...keys: string[]): unknown =>
      keys.reduce<unknown>(
        (node, key) => (node as Record<string, unknown> | undefined)?.[key],
        o,
      );
    const found =
      pick(json, "bytecode", "object") ??
      pick(json, "evm", "bytecode", "object") ??
      pick(json, "bytecode");
    if (typeof found !== "string")
      throw new Error(
        "No bytecode in this JSON (expected bytecode.object, as Foundry and solc write it)",
      );
    hex = found;
  }
  hex = hex.startsWith("0x") ? hex : `0x${hex}`;
  if (!/^0x([0-9a-fA-F]{2})+$/.test(hex))
    throw new Error("The verifier file is not hex bytecode");
  return hex.toLowerCase() as Hex;
}

/** verifyProof calldata for the envelope's evidence. */
export function evmVerifierCalldata(proof: Envelope["proof"]): Hex {
  return encodeFunctionData({
    abi: EZKL_VERIFIER_ABI,
    functionName: "verifyProof",
    args: [proof.bytes, proof.instances.map(BigInt)],
  });
}

/**
 * Deploys `creationBytecode` into a fresh, empty in-memory chain and calls
 * verifyProof with the envelope's evidence. Throws only when the verifier
 * cannot even be deployed (bad bytecode): an invalid proof is a result.
 */
export async function evmVerify(
  creationBytecode: Hex,
  proof: Envelope["proof"],
): Promise<EvmVerification> {
  const evm = await createEVM({
    common: new Common({ chain: Mainnet, hardfork: EVM_HARDFORK }),
    // Measure the size instead of refusing: a verifier too big for mainnet is
    // a finding to report, not a reason to skip the check.
    allowUnlimitedContractSize: true,
  });
  const gasLimit = 30_000_000n; // a full mainnet block

  // 1. Deploy: run the creation code; it returns the runtime code.
  const deployed = await evm.runCall({
    data: hexToBytes(creationBytecode),
    gasLimit,
    skipBalance: true,
  });
  const address = deployed.createdAddress;
  if (deployed.execResult.exceptionError || !address)
    throw new Error(
      `The verifier bytecode could not be deployed (${deployed.execResult.exceptionError?.error ?? "no contract created"})`,
    );
  const codeSize = (await evm.stateManager.getCode(address)).length;

  // 2. Call verifyProof(proof, instances).
  const call = await evm.runCall({
    to: address,
    data: hexToBytes(evmVerifierCalldata(proof)),
    gasLimit,
    skipBalance: true,
  });
  const { exceptionError, returnValue, executionGasUsed } = call.execResult;
  const accepted =
    !exceptionError &&
    returnValue.length === 32 &&
    decodeFunctionResult({
      abi: EZKL_VERIFIER_ABI,
      functionName: "verifyProof",
      data: bytesToHex(returnValue),
    }) === true;
  return {
    accepted,
    reverted: exceptionError !== undefined,
    gasUsed: executionGasUsed,
    codeSize,
  };
}
