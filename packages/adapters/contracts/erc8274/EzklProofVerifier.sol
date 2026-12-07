// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.20;

import "./IProofVerifier.sol";
import "../erc7992/IERCZKMLVerifier.sol";

// Kit reference IProofVerifier: the bridge from ERC-8274 to ERC-7992 (kit
// decisions G1-G3). ERC-8274 has no EZKL backend, so this is ours, written
// to its rules:
//   metadata = abi.encode(address erc7992Verifier, uint256 modelId)    (G2)
//   proof    = abi.encode(bytes output, bytes erc7992Proof)            (G2)
//   inputHash  = the ERC-7992 inputCommitment                         (G1)
//   outputHash = keccak256(output)                                     (G1)
//   proofSystem() = "zk/ezkl"                                          (G3)
//   proofProfile() = keccak256(abi.encode(proofSystem(), vkHash))      (G2)
// "When verification completes, verify() returns true for a valid proof and
// false for an invalid proof. If verification cannot be completed ... the
// call reverts." So: ERC-7992's verdict errors become false; any other revert
// (deprecated model, unsupported proof system, undecodable proof) is
// re-raised with its exact revert data.
contract EzklProofVerifier is IProofVerifier {
    bytes32 private _vkHash;

    function initialize(bytes32 vkHash) external {
        require(_vkHash == bytes32(0), "initialized");
        _vkHash = vkHash;
    }

    function proofSystem() public pure override returns (string memory) {
        return "zk/ezkl";
    }

    function proofProfile() external view override returns (bytes32) {
        return keccak256(abi.encode(proofSystem(), _vkHash));
    }

    function verify(
        bytes32 inputHash,
        bytes32 outputHash,
        bytes calldata metadata,
        bytes calldata proof
    ) external override returns (bool) {
        (address erc7992Verifier, uint256 modelId) = abi.decode(metadata, (address, uint256));
        (bytes memory output, bytes memory erc7992Proof) = abi.decode(proof, (bytes, bytes));
        if (keccak256(output) != outputHash) return false;

        try IERCZKMLVerifier(erc7992Verifier).verifyInference(
            modelId, inputHash, output, erc7992Proof
        ) {
            return true;
        } catch (bytes memory reason) {
            bytes4 selector = reason.length >= 4 ? bytes4(reason) : bytes4(0);
            if (
                selector == IERCZKMLVerifier.InvalidProof.selector ||
                selector == IERCZKMLVerifier.ModelMismatch.selector ||
                selector == IERCZKMLVerifier.InputCommitmentMismatch.selector ||
                selector == IERCZKMLVerifier.OutputMismatch.selector
            ) return false;
            assembly {
                revert(add(reason, 32), mload(reason))
            }
        }
    }
}
