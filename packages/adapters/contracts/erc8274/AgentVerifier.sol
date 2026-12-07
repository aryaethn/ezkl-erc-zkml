// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.0;

import "./IAgentVerifier.sol";
import "./IProofVerifier.sol";

// ERC-8274's reference AgentVerifier (pinned f18931ab, "Layer 2"), with one
// change: initialize() instead of the constructor, and `_verifier` in storage
// instead of immutable, because the dry run places this code at the
// Scenario's address and a constructor never runs (decision F4).
// The verification logic and the digest are the reference's, unchanged.
contract AgentVerifier is IAgentVerifier, IAgentProofProfile, IERC165 {

    IProofVerifier private _verifier; // reference: immutable
    bytes private _metadata;

    mapping(bytes32 => bool) private _authorizedAgents;
    mapping(bytes32 => bool) private _usedTasks;

    function initialize(
        IProofVerifier verifier_,
        bytes memory metadata_,
        bytes32[] memory authorizedAgents_
    ) external {
        require(address(_verifier) == address(0), "initialized");
        _verifier = verifier_;
        _metadata = metadata_;
        for (uint256 i = 0; i < authorizedAgents_.length; i++) {
            _authorizedAgents[authorizedAgents_[i]] = true;
        }
    }

    function agentProofProfile() public view override returns (bytes32) {
        return keccak256(abi.encode(
            address(_verifier),
            _verifier.proofProfile(),
            keccak256(_metadata)
        ));
    }

    function supportsInterface(bytes4 interfaceId) external pure override returns (bool) {
        return interfaceId == type(IAgentVerifier).interfaceId
            || interfaceId == type(IAgentProofProfile).interfaceId
            || interfaceId == type(IERC165).interfaceId;
    }

    function verify(
        bytes32 taskId,
        bytes32 agentId,
        bytes32 inputHash,
        bytes32 outputHash,
        bytes calldata proof
    ) external override returns (bool valid, bytes32 verificationDigest) {
        if (!_usedTasks[taskId] && _authorizedAgents[agentId]) {
            valid = _verifier.verify(inputHash, outputHash, _metadata, proof);
            if (valid) _usedTasks[taskId] = true;
        }

        bytes32 profile = agentProofProfile();
        uint256 ts = block.timestamp;
        bytes memory instanceId = abi.encodePacked(address(this));
        // chainId: UTF-8 bytes of the CAIP-2 identifier, e.g. "eip155:1"
        bytes memory chainId = bytes(string.concat("eip155:", _toDecimalString(block.chainid)));
        verificationDigest = keccak256(abi.encode(
            taskId, agentId, inputHash, outputHash, valid, profile, ts,
            instanceId, chainId
        ));

        emit VerificationCompleted(
            taskId, agentId, verificationDigest, valid, inputHash, outputHash,
            profile, ts, instanceId, chainId
        );
    }

    function _toDecimalString(uint256 value) private pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) { digits++; temp /= 10; }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
