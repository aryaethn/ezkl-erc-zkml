# ezkl-erc-zkml

**Check one zkML proof against four ERCs.** See exactly what an [EZKL](https://github.com/zkonduit/ezkl) proof becomes in ERC-7992, ERC-8274, ERC-8004 and ERC-8183: the calldata, the hashes, and every place the standards disagree.

**Live:** https://aryaethn.github.io/ezkl-erc-zkml/ (runs entirely in your browser; your files are never uploaded)

![Check one zkML proof against four ERCs](apps/web/public/og.png)

## What it does

- **Verifies** an EZKL proof twice: with EZKL's WASM verifier, and with the Solidity verifier EZKL generates for chains, run in an EVM inside your browser (gas used, contract size, and whether the two agree). The same checks run from the command line.
- **Maps** it to all four standards, each pinned to an exact revision of its draft:

  | Standard                      | What it covers                                 | Calls built                               |
  | ----------------------------- | ---------------------------------------------- | ----------------------------------------- |
  | [ERC-7992](specs/erc-7992.md) | Model registry and zk inference verification   | `registerModel`, `verifyInference`        |
  | [ERC-8274](specs/erc-8274.md) | Backend-neutral proof verifier and agent layer | `verify` (both layers)                    |
  | [ERC-8004](specs/erc-8004.md) | Agent validation registry                      | `validationRequest`, `validationResponse` |
  | [ERC-8183](specs/erc-8183.md) | Job escrow with an evaluator                   | `submit`, `complete`                      |

- **Executes every call it builds** (the Workbench's Dry-run button, or `simulate`): against reference contracts for all four standards in an in-memory EVM, and checks each prediction, down to the revert data and the ERC-8274 digest. The reference contracts start from the specs' own reference code ([`packages/adapters/contracts`](packages/adapters/contracts)); they are not audited.
- **Shows the mapping issues:** 10 places where moving one proof between the drafts needs a choice, each with quotes from both specs. Three can be switched live, and every hash and calldata follows.
- **Exports conformance vectors:** a pack of 8 valid and invalid cases with expected outputs ([`vectors/tiny-linear.vectors.json`](vectors/tiny-linear.vectors.json)), and checks any pack against the kit, down to the differing byte.

The kit builds calldata and simulates; it never signs or sends a transaction.

## Command line

From a clone, with Node 26 and pnpm 9:

```sh
pnpm install
pnpm ezkl-erc-zkml verify examples/tiny-linear/artifacts --evm
pnpm ezkl-erc-zkml calldata examples/tiny-linear/artifacts --json
pnpm ezkl-erc-zkml vectors <ezkl-output-dir> -o my.vectors.json
pnpm ezkl-erc-zkml check vectors/tiny-linear.vectors.json
pnpm ezkl-erc-zkml simulate examples/tiny-linear/artifacts
```

Exit codes: `0` success, `1` the check failed, `2` wrong usage or unusable input. `pnpm ezkl-erc-zkml --help` lists every option.

**For AI agents:** [`skill/SKILL.md`](skill/SKILL.md) is an Agent Skills file (Claude Code, Codex and others) with recipes, such as making an agent's outputs verifiable under ERC-8004.

## Requirements on the proof

The kit binds each proof to its input and model, so the EZKL circuit needs `input_visibility = "hashed"`, `output_visibility = "public"` and `param_visibility = "fixed"`. [`examples/tiny-linear/make_proof.py`](examples/tiny-linear/make_proof.py) builds the bundled example this way. Verification uses EZKL 22.0.1.

For the EVM check, add EZKL's compiled Solidity verifier as `verifier.bin` (hex, or a Foundry / solc JSON build). [`examples/tiny-linear/make_evm_verifier.py`](examples/tiny-linear/make_evm_verifier.py) generates and compiles the example's: its `verifyProof` costs 572,515 gas, and the contract (18,320 bytes) fits under Ethereum's 24,576-byte limit.

## Repository

| Path                   | Contents                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `apps/web`             | The web app (React, Vite, Tailwind, TanStack Router)                                                                  |
| `packages/adapters`    | The four adapters, envelope rules, mapping issues and vector packs: pure TypeScript shared by the web app and the CLI |
| `packages/cli`         | The command-line tool                                                                                                 |
| `specs/`               | Byte-exact snapshots of the pinned draft revisions; every quoted sentence is checked against them in the tests        |
| `vectors/`             | The committed vector pack; CI fails if it no longer matches the adapters                                              |
| `examples/tiny-linear` | A small EZKL model, its proof and verification files (with a test-only SRS: never use it for real proofs)             |

Development:

```sh
pnpm dev          # the web app at http://localhost:5173
pnpm test         # unit tests, including a real EZKL verification
pnpm test:e2e     # browser tests in Chromium, Firefox and WebKit
```

Every push to `main` runs these checks in GitHub Actions and deploys the site when they pass.

## Status

**BN254 warning (December 2026).** The Ethereum Foundation [advises](https://blog.ethereum.org/2026/12/06/bn254-security-warning) treating the BN254 curve as insecure, even against classical attackers, and EZKL has [deprecated](https://github.com/zkonduit/ezkl#readme) its public version. The kit's EZKL proofs and verifiers use BN254. Use the kit to study how a proof maps to the four standards, not as evidence that a proof is secure.

All four standards are drafts, so the mappings are proposals to confirm with their authors, not settled facts. Each one cites the spec text it comes from.

## License

[Apache-2.0](LICENSE), except:

- `specs/`: exact copies of the ERCs, which are CC0-1.0.
- `packages/adapters/contracts/`: CC0-1.0, like the specs' reference code they start from.
- `examples/tiny-linear/artifacts/Verifier.sol` and its compiled `verifier.bin`: generated by EZKL, MIT as the file's header says.
