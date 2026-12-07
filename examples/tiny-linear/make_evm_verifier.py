"""The bundled example's Solidity verifier (v1 step E, decision E2).

Usage (from examples/tiny-linear, with the EZKL 22.0.1 venv that made the proof,
and solc 0.8.21 on PATH):
  ../../spikes/ezkl-verify/prover/.venv-v22/bin/python make_evm_verifier.py artifacts

Writes (into the artifacts folder):
  Verifier.sol       EZKL's generated Solidity verifier (the verifying key is
                     embedded: reusable=False)
  verifier.bin       its creation bytecode, 0x-hex, compiled with solc
                     (optimizer on, EVM version shanghai, no metadata hash, so
                     the bytes are reproducible)
  calldata.bin       EZKL's own encoding of verifyProof(proof, instances) for
                     proof.json: the tests check the kit encodes it identically
"""

import asyncio
import inspect
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import ezkl

SOLC_VERSION = "0.8.21"
EVM_VERSION = "shanghai"


async def call(fn, **kwargs):
    """Some EZKL calls return awaitables, some return values. Handle both."""
    result = fn(**kwargs)
    if inspect.isawaitable(result):
        result = await result
    return result


async def main(out: Path) -> None:
    p = {name: str(out / name) for name in
         ["vk.key", "settings.json", "kzg.srs", "proof.json", "Verifier.sol", "calldata.bin"]}

    with tempfile.TemporaryDirectory() as tmp:
        abi = str(Path(tmp) / "Verifier.abi")
        ok = await call(ezkl.create_evm_verifier, vk_path=p["vk.key"], settings_path=p["settings.json"],
                        sol_code_path=p["Verifier.sol"], abi_path=abi, srs_path=p["kzg.srs"], reusable=False)
        print("create_evm_verifier ->", ok)

    ok = await call(ezkl.encode_evm_calldata, proof=p["proof.json"], calldata=p["calldata.bin"])
    print("encode_evm_calldata ->", type(ok).__name__)

    version = subprocess.run(["solc", "--version"], capture_output=True, text=True, check=True).stdout
    if f"Version: {SOLC_VERSION}" not in version:
        sys.exit(f"Needs solc {SOLC_VERSION}, found:\n{version}")
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["solc", "--optimize", "--evm-version", EVM_VERSION, "--metadata-hash", "none",
                        "--bin", "-o", tmp, p["Verifier.sol"]], check=True)
        bins = list(Path(tmp).glob("*.bin"))
        # The generated file holds one verifier contract (plus nothing else).
        main_bin = max(bins, key=lambda b: b.stat().st_size)
        hex_code = main_bin.read_text().strip()
        (out / "verifier.bin").write_text("0x" + hex_code + "\n")
        print(f"compiled {main_bin.stem}: {len(hex_code) // 2} bytes of creation code")


if __name__ == "__main__":
    if len(sys.argv) != 2 or shutil.which("solc") is None:
        sys.exit(__doc__)
    asyncio.run(main(Path(sys.argv[1]).resolve()))
