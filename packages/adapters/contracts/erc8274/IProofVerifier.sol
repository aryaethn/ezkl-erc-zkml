// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.0;

// From ERC-8274 (pinned f18931ab), "IProofVerifier", unchanged (comments trimmed).
interface IProofVerifier {
    function verify(
        bytes32 inputHash,
        bytes32 outputHash,
        bytes calldata metadata,
        bytes calldata proof
    ) external returns (bool);

    function proofSystem() external view returns (string memory);

    /// SHOULD equal keccak256(abi.encode(proofSystem(), deploymentSalt)).
    function proofProfile() external view returns (bytes32);
}
