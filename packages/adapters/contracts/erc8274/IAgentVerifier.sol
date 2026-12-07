// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.0;

// From ERC-8274 (pinned f18931ab), "IAgentVerifier", unchanged (comments trimmed).
interface IAgentVerifier {
    event VerificationCompleted(
        bytes32 indexed taskId,
        bytes32 indexed agentId,
        bytes32 indexed verificationDigest,
        bool    valid,
        bytes32 inputHash,
        bytes32 outputHash,
        bytes32 agentProofProfile,
        uint256 timestamp,
        bytes   instanceId,
        bytes   chainId
    );

    function verify(
        bytes32 taskId,
        bytes32 agentId,
        bytes32 inputHash,
        bytes32 outputHash,
        bytes calldata proof
    ) external returns (bool valid, bytes32 verificationDigest);
}

// From ERC-8274, "IAgentProofProfile".
interface IAgentProofProfile {
    function agentProofProfile() external view returns (bytes32);
}

// ERC-165, as the reference imports it.
interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}
