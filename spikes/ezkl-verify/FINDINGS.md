# Spike: EZKL proof verification in the browser

Date: 2026-12-06. Question: does a real EZKL proof verify inside a browser tab?

**Answer: yes**, with `@ezkljs/engine` 22.0.1 on the main thread, in Chrome (headless), with COOP/COEP headers.

## Setup

- Model: one linear neuron, `y = x·W + b`, 4 inputs, built directly as ONNX (`prover/make_proof.py`). Input `[1, 2, 3, 4]`, expected output 6.1, proved output 6.09998 (fixed-point scale 2^13).
- Provers: Python `ezkl` 22.0.1 and 23.0.5, each in its own `uv` venv (`prover/.venv-v22`, `.venv-v23`).
- Verifier: `@ezkljs/engine` 22.0.1 (latest on npm, published Apr 2025). Page: `web/`, run with `pnpm dev`.

## Results (browser, v22 engine)

| Proof | Valid | Tampered proof bytes | Tampered public instance |
| --- | --- | --- | --- |
| v22 | `true`, 67–135 ms | throws (invalid curve point) | throws (constraints not satisfied) |
| v23 as produced | throws: `missing field transcript_type` | same | same |
| v23 + `transcript_type: "EVM"`, `commitment: "KZG"` added | `true`, 67 ms | throws | throws |

Other numbers: WASM is 9.8 MB; init 18–64 ms warm. Three back-to-back verifies froze the main thread for 196–380 ms.

## Findings that affect the plan

1. **Version gap.** The browser engine is stuck at 22.0.1. v23 proofs fail on JSON shape only; the cryptography still verifies once two fields are re-added. Options for the MVP: accept only v22 proofs, or normalise v23 proofs with a shim (a decision to make).
2. **EZKL's public SRS bucket is gone** (`trusted-setup-halo2kzg` S3 returns 403). `get_srs` crashes with a misleading parse error. The spike used `gen_srs`, which is **insecure, testing only**. The MVP needs a real SRS source (a decision to make).
3. **Rejection has two forms.** The engine either returns `false` or throws. The adapters and the vector pack must treat both as "rejected", and should record which one occurred.
4. **Defaults changed between versions.** v22: input `Private`, params `Private`. v23: input `Public`, params `Fixed`. Whether the proof binds the input decides how ERC-7992's `inputCommitment` can be checked. The kit should read visibility from `settings.json`, not assume it.
5. **Python API break.** EZKL 23 removed `prove(proof_type=...)`.
6. **Bundling.** Vite must exclude `@ezkljs/engine` from pre-bundling (or the `.wasm` URL breaks) but must include its CommonJS dependency `json-bigint`.
7. **Main-thread blocking is real** (up to 380 ms here, on a 4-input model). A Web Worker is required, as planned for Phase 6.

## Upstream status (github.com/zkonduit/ezkl, checked 2026-12-06)

- Both packages come from this repo. Python `ezkl` is built from `src/bindings/python.rs`. `@ezkljs/engine` 22.0.1 was built from `src/bindings/wasm.rs` and published 31 minutes after the v22.0.1 GitHub release (2025-04-23).
- **The JS/WASM bindings were removed upstream** in PR #1013, "refactor!: rm ios,js,aggregation" (merged 2025-10-10). No newer browser engine will come from upstream; 22.0.1 is the last one.
- The repo was last pushed 2026-02-20 (v23.0.5).
- **No licence found**: no LICENSE file at `main` or at `v22.0.1`, and no licence declared on npm or PyPI. The README mentions only a contributor CLA to Zkonduit Inc. This needs resolving before the kit redistributes the engine's WASM on a public site.

## How to re-run

The test SRS files, proving keys and Python venvs are not in git. From `spikes/ezkl-verify/`:

```sh
cd prover
uv venv --python 3.12 .venv-v22 && uv pip install --python .venv-v22/bin/python "ezkl==22.0.1" onnx numpy
uv venv --python 3.12 .venv-v23 && uv pip install --python .venv-v23/bin/python "ezkl==23.0.5" onnx numpy
.venv-v22/bin/python make_proof.py ../web/public/artifacts/v22   # regenerates everything, incl. kzg.srs
.venv-v23/bin/python make_proof.py ../web/public/artifacts/v23
cp ../web/public/artifacts/v23/kzg.srs ../web/public/artifacts/v23-shim/   # shim reuses v23's SRS
cd ../web && pnpm install && pnpm dev   # then open the URL Vite prints
```

Regenerating changes the proofs (new random SRS), so the committed `v23-shim/proof.json` only matches the SRS it was made with. After regenerating v23, rebuild the shim: copy `v23/` to `v23-shim/` and add `"transcript_type": "EVM"` and `"commitment": "KZG"` to its `proof.json`.

## Not tested yet

- The engine's multi-threaded mode (`initThreadPool`). Single-threaded verify was enough here.
- Safari and Firefox; phones.
- Larger models (verify time grows with circuit size).
- The in-browser EVM path (`@ezkljs/verify`). That is v1 scope.
