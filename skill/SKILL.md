---
name: ezkl-erc-zkml
description: Turn an EZKL zkML proof into ERC-7992, ERC-8274, ERC-8004 and ERC-8183 calls, verify it, build conformance vector packs, and check a pack against the kit. Use when the user wants an AI agent's or model's output to be verifiable on-chain under these ERCs, asks for calldata for registerModel / verifyInference / IProofVerifier.verify / validationRequest / validationResponse / ERC-8183 submit or complete, or wants to test an implementation against the ezkl-erc-zkml vectors.
---

# ezkl-erc-zkml

One EZKL proof, checked against four draft standards:

- **ERC-7992**: model registry and zk inference verification (`registerModel`, `verifyInference`).
- **ERC-8274**: backend-neutral `IProofVerifier.verify` and the agent layer `IAgentVerifier.verify`, which yields a `verificationDigest`.
- **ERC-8004**: validation registry (`validationRequest`, `validationResponse`).
- **ERC-8183**: job escrow (`submit`, then the evaluator's `complete`).

Everything runs locally. The tool builds calldata; it never signs or sends a transaction, and never needs a private key. Do not ask the user for one.

## Setup

From a clone of https://github.com/aryaethn/ezkl-erc-zkml, with Node 26 and pnpm 9:

```sh
pnpm install
pnpm ezkl-erc-zkml --help
```

Always pass `--json` when you read the output yourself. Run commands from the repository root; relative paths are resolved from the folder the command was typed in.

## Commands

| Command                   | Input                                              | Output                                                                                                                                                    |
| ------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `envelope <dir>`          | EZKL files                                         | The proof envelope: model commitment, inference claim, evidence                                                                                           |
| `verify <dir> [--evm]`    | EZKL files, including `kzg.srs`                    | EZKL verification plus the ERC-7992 checks; with `--evm`, also EZKL's Solidity verifier in an in-memory EVM (gas used, contract size, agreement)          |
| `calldata <dir>`          | EZKL files, optional `--scenario`                  | Every standard's calls (address, signature, arguments, calldata) and outcome                                                                              |
| `vectors <dir> [-o file]` | EZKL files                                         | A conformance pack: 8 valid and invalid cases with expected outputs                                                                                       |
| `check <pack.json>`       | A vector pack                                      | Which cases still match the kit, and the exact differing values                                                                                           |
| `simulate <dir>`          | EZKL files, including `kzg.srs` and `verifier.bin` | Every standard's calls executed against the kit's reference contracts in an in-memory EVM: each call's result, gas, and whether it matched the prediction |

**Exit codes:** `0` success, `1` the check failed (invalid proof, failed binding, pack differs), `2` wrong usage or unusable input. A `1` is a finding to report; a `2` means fix the command or the files.

**EZKL files** in `<dir>`, by their default names: `proof.json`, `settings.json`, `vk.key`, `kzg.srs` (needed to verify), `network.onnx` (gives modelHash), `network.compiled` (gives circuitHash), `verifier.bin` (EZKL's compiled Solidity verifier, for `--evm`: hex or a Foundry / solc JSON build; see `examples/tiny-linear/make_evm_verifier.py`). Other names: `--proof`, `--settings`, `--vk`, `--srs`, `--onnx`, `--compiled`, `--verifier`. Without the model files, pass `--model-hash` and `--circuit-hash`.

**Claims:** `--model-id` (the registry's uint256 id, default `1`), `--uri` (default `urn:example:model`), and `--nonce` (bytes32). Without `--nonce`, a random nonce is used and reported: pass the same nonce again to reproduce the same envelope.

## Requirements on the EZKL proof

The kit binds the proof to the input and the model, so the circuit must be set up like this (see `examples/tiny-linear/make_proof.py`):

```python
run_args.input_visibility = "hashed"   # Poseidon(input) is a public instance
run_args.output_visibility = "public"
run_args.param_visibility = "fixed"    # the weights are part of the verifying key
```

Prove the way that script does. The kit verifies with EZKL 22.0.1 (Node and browser); proofs made with other EZKL versions may not verify. If the settings don't fit the rules above, the tool exits with `2` and says which rule failed.

## Recipes

### Make an agent's output verifiable under ERC-8004

1. Produce the EZKL proof as above, then check it: `pnpm ezkl-erc-zkml verify <dir> --json` (add `--evm` when a `verifier.bin` exists: it also reports the on-chain gas cost and whether the verifier fits under the 24,576-byte contract limit). Stop and report if the exit code is not `0`.
2. Write a scenario file with the user's real values: CAIP-2 `chain`, the contract addresses, the ERC-8004 `agentId`, the `validator`, `requestURI` and `responseURI`. Start from the `scenario` object in `calldata <dir> --json` output (the kit's example values) and replace every value. Never invent addresses: ask for them. Set `modelDeprecated` to `false` unless the registry says otherwise.
3. `pnpm ezkl-erc-zkml calldata <dir> --scenario scenario.json --nonce <bytes32> --json`
4. From `standards.erc8004`, the agent's owner sends `validationRequest`, and the validator sends `validationResponse` (response `100` when verified, tag `zk/ezkl`). Publish the request and response documents (the `request document` and `response document` records) at the two URIs: their keccak256 hashes are `requestHash` and `responseHash`.

### Settle an ERC-8183 job with a proof

Same steps, then use `standards.erc8183`: the provider calls `submit` with `deliverable` = the ERC-7992 `inferenceId`, and the evaluator calls `complete` with `reason` = the ERC-8274 `verificationDigest`. If `erc8183.outcome.value` is `refused`, there is no `complete` call: an invalid proof leaves the job open until it expires (it is not rejected).

### Check an implementation against the vectors

Build the reference pack once, or use `vectors/tiny-linear.vectors.json`. Then `pnpm ezkl-erc-zkml check <their-pack.json>` exits `0` if every case matches and `1` otherwise, printing each differing value with the changed bytes in `[brackets]`. A note about a different spec pin means the difference may come from a newer or older draft.

### Check that the calls actually execute

`pnpm ezkl-erc-zkml simulate <dir> --json` runs every call `calldata` builds against reference contracts (from the specs' own reference code where it exists) on a fresh in-memory chain with the scenario's chain id and timestamp. Exit `0` means every call did exactly what was predicted, including the revert data of invalid proofs. A standard reports `not-simulated` with a reason when the chain is not `eip155:<id>`, the ERC-8183 `jobId` is above 64, or a mapping choice is not the default (the reference contracts implement the defaults). The reference contracts are not audited.

### Explain a failure

| Revert or result                               | Meaning                                                                    | Usual cause                                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `OutputMismatch()`                             | The claimed output is not the proof's public outputs                       | Output edited, or ABI-encoded differently                                                    |
| `InputCommitmentMismatch()`                    | inputCommitment does not follow from the proof's input hash and the nonce  | Wrong nonce (e.g. a replay with a new nonce)                                                 |
| `ModelMismatch()`                              | The verifying key does not hash to the registered vkHash                   | Wrong `vk.key`, or a different model version                                                 |
| `InvalidProof()`                               | EZKL rejected the proof                                                    | Tampered proof, or proof and key from different setups                                       |
| `UnsupportedProofSystem(bytes4)`               | proofSystemId is not `ezkl-halo2-kzg-bn254-v1`                             | Wrong proofSystemId in the commitment                                                        |
| `VerificationRefused_ModelDeprecated(uint256)` | The registry marks the model deprecated                                    | `modelDeprecated: true` in the scenario                                                      |
| `VerificationIncomplete()` (`simulate`)        | The EZKL check could not finish within its gas budget: no verdict          | The verifier costs more than the reference verifier's budget, or too little gas was sent     |
| ERC-8274 `reverts`                             | ERC-7992 could not verify, so `verify()` reverts with no digest            | Any of the last three rows, or an undecodable proof                                          |
| ERC-8274 `invalid`                             | ERC-7992 gave a verdict error, so `verify()` returns false                 | Any of the first four rows                                                                   |
| `verifiersAgree: false` (`verify --evm`)       | EZKL's WASM verifier and its Solidity verifier judge the proof differently | A verifier built from another verifying key, or a bug in one of them: report it as a finding |

## Mapping choices

Where the four drafts leave a choice open, the kit picks one and documents it (Mapping issues on the Workbench, `packages/adapters/src/mappingIssues.ts`). Three can be switched, and every derived hash and calldata follows:

- `--choice inputHash=inputCommitment|ezklInputHash`
- `--choice outputHash=keccakOutput|keccakPackedOutputs`
- `--choice requestHash=requestDocument|inferenceId`

Report which choices you used: a vector pack records them, and two implementations only agree when they use the same ones.

## Limits

- EZKL proofs here use BN254, which the Ethereum Foundation advises treating as insecure (December 2026); EZKL has deprecated its public version. Tell the user this before they rely on any result.
- The specs are drafts. Each adapter follows a pinned revision (`specs/`, and the Specs screen of the web app).
- `check` reuses each case's recorded verification result; it does not re-run EZKL.
- Test SRS files (like the bundled example's) are insecure: never use them for real proofs.
- The web app is at https://aryaethn.github.io/ezkl-erc-zkml/.
