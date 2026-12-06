"""Bundled example: a tiny ONNX model with an EZKL proof whose INPUT IS BOUND.

Usage (from examples/tiny-linear, with any EZKL 22.0.1 venv, e.g. the spike's):
  ../../spikes/ezkl-verify/prover/.venv-v22/bin/python make_proof.py artifacts

Differs from the spike: input_visibility = "hashed" (Poseidon hash of the input
becomes a public instance), so the proof is tied to the input. This is what
ERC-7992's inputCommitment builds on (decision D3, 2026-12-06).

Writes (into out_dir): network.onnx, input.json, settings.json, network.compiled,
vk.key, kzg.srs, witness.json, proof.json. The proving key (pk.key) is large and
only needed by the prover, so it goes into prover/prover-only/<out_dir name>/.
"""

import asyncio
import inspect
import json
import sys
import time
from pathlib import Path

import ezkl
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper


async def call(fn, **kwargs):
    """Some EZKL calls return awaitables, some return values. Handle both."""
    result = fn(**kwargs)
    if inspect.isawaitable(result):
        result = await result
    return result


def build_model(path: Path) -> None:
    """y = x @ W + b, with x: [1, 4], W: [4, 1], b: [1]. A one-neuron linear model."""
    w = numpy_helper.from_array(np.array([[0.5], [-0.25], [1.0], [0.75]], dtype=np.float32), "W")
    b = numpy_helper.from_array(np.array([0.1], dtype=np.float32), "b")
    graph = helper.make_graph(
        nodes=[
            helper.make_node("MatMul", ["x", "W"], ["xw"]),
            helper.make_node("Add", ["xw", "b"], ["y"]),
        ],
        name="tiny_linear",
        inputs=[helper.make_tensor_value_info("x", TensorProto.FLOAT, [1, 4])],
        outputs=[helper.make_tensor_value_info("y", TensorProto.FLOAT, [1, 1])],
        initializer=[w, b],
    )
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 13)])
    model.ir_version = 8  # conservative, readable by older tract versions inside EZKL
    onnx.checker.check_model(model)
    onnx.save(model, path)


def run_args() -> "ezkl.PyRunArgs":
    args = ezkl.PyRunArgs()
    args.input_visibility = "hashed"   # -> "hashed/public": Poseidon(input) is public
    args.output_visibility = "public"
    args.param_visibility = "fixed"    # weights baked into the circuit (and the vk)
    return args


async def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    # The proving key is large and prover-only: keep it out of any web-served folder.
    private = Path(__file__).parent / "prover-only"
    private.mkdir(parents=True, exist_ok=True)

    p = {name: str(out / name) for name in [
        "network.onnx", "input.json", "settings.json", "network.compiled",
        "vk.key", "kzg.srs", "witness.json", "proof.json",
    ]}
    pk = str(private / "pk.key")

    build_model(Path(p["network.onnx"]))
    with open(p["input.json"], "w") as f:
        json.dump({"input_data": [[1.0, 2.0, 3.0, 4.0]]}, f)

    steps = [
        ("gen_settings", ezkl.gen_settings, dict(
            model=p["network.onnx"], output=p["settings.json"], py_run_args=run_args())),
        ("calibrate_settings", ezkl.calibrate_settings, dict(
            data=p["input.json"], model=p["network.onnx"], settings=p["settings.json"], target="resources")),
        ("compile_circuit", ezkl.compile_circuit, dict(
            model=p["network.onnx"], compiled_circuit=p["network.compiled"], settings_path=p["settings.json"])),
        # get_srs would download EZKL's public SRS, but that S3 bucket returns 403 (found
        # 2026-12-06). gen_srs makes a local, INSECURE test SRS: fine for a spike, never for prod.
        ("gen_srs (TEST ONLY)", lambda settings, srs_path: ezkl.gen_srs(
            srs_path, json.load(open(settings))["run_args"]["logrows"]),
            dict(settings=p["settings.json"], srs_path=p["kzg.srs"])),
        ("gen_witness", ezkl.gen_witness, dict(
            data=p["input.json"], model=p["network.compiled"], output=p["witness.json"])),
        ("setup", ezkl.setup, dict(
            model=p["network.compiled"], vk_path=p["vk.key"], pk_path=pk, srs_path=p["kzg.srs"])),
        # EZKL 23 removed prove()'s proof_type argument; 22 still accepts it.
        ("prove", ezkl.prove, dict(
            witness=p["witness.json"], model=p["network.compiled"], pk_path=pk,
            proof_path=p["proof.json"], srs_path=p["kzg.srs"],
            **({"proof_type": "single"} if "proof_type" in (ezkl.prove.__text_signature__ or "") else {}))),
        ("verify (python)", ezkl.verify, dict(
            proof_path=p["proof.json"], settings_path=p["settings.json"],
            vk_path=p["vk.key"], srs_path=p["kzg.srs"])),
    ]

    for name, fn, kwargs in steps:
        t0 = time.perf_counter()
        result = await call(fn, **kwargs)
        ms = (time.perf_counter() - t0) * 1000
        shown = result if isinstance(result, (bool, int, str)) else type(result).__name__
        print(f"{name:20s} {ms:8.1f} ms  -> {shown}")
        if result is False:
            sys.exit(f"step {name} returned False")

    print(f"\nezkl {ezkl.__version__}: artifacts in {out}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    asyncio.run(main(Path(sys.argv[1]).resolve()))
