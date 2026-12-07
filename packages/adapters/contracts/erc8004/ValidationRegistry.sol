// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";

// Kit reference ERC-8004 Validation Registry, written from the spec's
// "Validation Registry" section (pinned 503591a6); the spec has no reference
// contract. Its rules, as implemented:
// - initialize(address identityRegistry_), visible via getIdentityRegistry().
// - validationRequest "MUST be called by the owner or operator of agentId".
// - validationResponse "MUST be called by the validatorAddress specified in
//   the original request"; response is 0..100; it "can be called multiple
//   times for the same requestHash".
// - Stores requestHash, validatorAddress, agentId, response, responseHash,
//   lastUpdate and tag.
// getSummary is left out: the dry run does not use it.
contract ValidationRegistry {
    struct Status {
        address validatorAddress;
        uint256 agentId;
        uint8 response;
        bytes32 responseHash;
        string tag;
        uint256 lastUpdate;
    }

    address private _identityRegistry;
    mapping(bytes32 => Status) private _status;
    mapping(uint256 => bytes32[]) private _agentValidations;
    mapping(address => bytes32[]) private _validatorRequests;

    event ValidationRequest(address indexed validatorAddress, uint256 indexed agentId, string requestURI, bytes32 indexed requestHash);
    event ValidationResponse(address indexed validatorAddress, uint256 indexed agentId, bytes32 indexed requestHash, uint8 response, string responseURI, bytes32 responseHash, string tag);

    error NotAgentOwnerOrOperator(uint256 agentId, address caller);
    error NotTheValidator(bytes32 requestHash, address caller);
    error UnknownRequest(bytes32 requestHash);
    error ResponseOutOfRange(uint8 response);
    error ZeroValidator();

    function initialize(address identityRegistry_) external {
        require(_identityRegistry == address(0), "initialized");
        _identityRegistry = identityRegistry_;
    }

    function getIdentityRegistry() external view returns (address) {
        return _identityRegistry;
    }

    function validationRequest(address validatorAddress, uint256 agentId, string calldata requestURI, bytes32 requestHash) external {
        IERC721 identity = IERC721(_identityRegistry);
        address owner = identity.ownerOf(agentId);
        if (msg.sender != owner && !identity.isApprovedForAll(owner, msg.sender) && identity.getApproved(agentId) != msg.sender)
            revert NotAgentOwnerOrOperator(agentId, msg.sender);
        if (validatorAddress == address(0)) revert ZeroValidator();
        _status[requestHash] = Status(validatorAddress, agentId, 0, bytes32(0), "", 0);
        _agentValidations[agentId].push(requestHash);
        _validatorRequests[validatorAddress].push(requestHash);
        emit ValidationRequest(validatorAddress, agentId, requestURI, requestHash);
    }

    function validationResponse(bytes32 requestHash, uint8 response, string calldata responseURI, bytes32 responseHash, string calldata tag) external {
        Status storage status = _status[requestHash];
        if (status.validatorAddress == address(0)) revert UnknownRequest(requestHash);
        if (msg.sender != status.validatorAddress) revert NotTheValidator(requestHash, msg.sender);
        if (response > 100) revert ResponseOutOfRange(response);
        status.response = response;
        status.responseHash = responseHash;
        status.tag = tag;
        status.lastUpdate = block.timestamp;
        emit ValidationResponse(status.validatorAddress, status.agentId, requestHash, response, responseURI, responseHash, tag);
    }

    function getValidationStatus(bytes32 requestHash) external view returns (address validatorAddress, uint256 agentId, uint8 response, bytes32 responseHash, string memory tag, uint256 lastUpdate) {
        Status storage s = _status[requestHash];
        return (s.validatorAddress, s.agentId, s.response, s.responseHash, s.tag, s.lastUpdate);
    }

    function getAgentValidations(uint256 agentId) external view returns (bytes32[] memory) {
        return _agentValidations[agentId];
    }

    function getValidatorRequests(address validatorAddress) external view returns (bytes32[] memory) {
        return _validatorRequests[validatorAddress];
    }
}
