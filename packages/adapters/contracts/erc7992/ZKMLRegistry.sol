// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.20;

import "./IERCZKMLRegistry.sol";

// Kit reference registry. ERC-7992 gives only the interface, so this is ours:
// the smallest implementation of its MUST rules ("registerModel MUST return a
// unique modelId", "updateModel and deprecateModel MUST only be callable by
// the model owner", "getModel MUST return the current commitment, deprecation
// status, and owner").
//
// Versioning policy (the spec asks for it to be documented): updateModel
// keeps the modelId; a new model needs a new registration.
//
// Dry-run hook: initialize(firstModelId) sets the next id, so registering the
// envelope's commitment yields the envelope's own modelId.
contract ZKMLRegistry is IERCZKMLRegistry {
    struct Entry {
        ModelCommitment commitment;
        bool deprecated;
        address owner;
    }

    uint256 private _nextModelId;
    bool private _initialized;
    mapping(uint256 => Entry) private _models;

    function initialize(uint256 firstModelId) external {
        require(!_initialized, "initialized");
        _initialized = true;
        _nextModelId = firstModelId;
    }

    function registerModel(ModelCommitment calldata commitment)
        external
        returns (uint256 modelId)
    {
        modelId = _nextModelId++;
        _models[modelId] = Entry(commitment, false, msg.sender);
        emit ModelRegistered(modelId, msg.sender, commitment);
    }

    function updateModel(uint256 modelId, ModelCommitment calldata newCommitment)
        external
    {
        Entry storage entry = _owned(modelId);
        emit ModelUpdated(modelId, entry.commitment, newCommitment);
        entry.commitment = newCommitment;
    }

    function deprecateModel(uint256 modelId) external {
        _owned(modelId).deprecated = true;
        emit ModelDeprecated(modelId);
    }

    function getModel(uint256 modelId)
        external
        view
        returns (ModelCommitment memory commitment, bool deprecated, address owner)
    {
        Entry storage entry = _models[modelId];
        if (entry.owner == address(0)) revert ModelNotFound(modelId);
        return (entry.commitment, entry.deprecated, entry.owner);
    }

    function _owned(uint256 modelId) private view returns (Entry storage entry) {
        entry = _models[modelId];
        if (entry.owner == address(0)) revert ModelNotFound(modelId);
        if (entry.owner != msg.sender) revert NotModelOwner(modelId, msg.sender);
    }
}
