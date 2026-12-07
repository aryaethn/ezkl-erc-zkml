// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.0;

import "./IAgentVerifier.sol";

// ERC-8274's reference ProofEvaluator (pinned f18931ab, "Layer 3 — Settlement
// Contract (ERC-8183)"), with one change: initialize() instead of the
// constructor, and `_acp` in storage instead of immutable (decision F4).
// IAgentVerifiable is inlined (the reference imports it from its own file).

interface IAgentVerifiable {
    function getAgentVerifier() external view returns (IAgentVerifier);

    event AgentVerifierUpdated(bytes data);
}

interface IACP {
    function complete(uint256 jobId, bytes32 reason, bytes calldata data) external;
    function reject(uint256 jobId, bytes32 reason, bytes calldata data) external;
}

contract ProofEvaluator is IAgentVerifiable {
    IAgentVerifier private _agentVerifier;
    IACP private _acp; // reference: immutable

    function initialize(IAgentVerifier agentVerifier_, IACP acp_) external {
        require(address(_acp) == address(0), "initialized");
        _agentVerifier = agentVerifier_;
        _acp = acp_;
        emit AgentVerifierUpdated(abi.encode(address(0), address(agentVerifier_)));
    }

    function getAgentVerifier() external view returns (IAgentVerifier) {
        return _agentVerifier;
    }

    /// @dev The presented proof did not verify. The job is not rejected: anyone can call settle().
    error PresentationRefused(uint256 jobId, bytes32 verificationDigest);

    function settle(
        uint256 jobId,
        bytes32 agentId,
        bytes32 inputHash,
        bytes32 outputHash,
        bytes calldata proof
    ) external {
        bytes32 taskId = bytes32(jobId);
        (bool valid, bytes32 verificationDigest) =
            _agentVerifier.verify(taskId, agentId, inputHash, outputHash, proof);

        if (!valid) revert PresentationRefused(jobId, verificationDigest);
        _acp.complete(jobId, verificationDigest, "");
    }
}
