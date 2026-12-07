// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC721/ERC721Upgradeable.sol";

// Kit reference ERC-8004 identity registry. The spec gives function
// signatures but no reference contract, so this is ours: the part the
// validation registry needs. Agents are ERC-721 tokens ("tokenId ... is
// referred to as agentId"), minted by register().
//
// Dry-run hook: initialize(firstAgentId) sets the next id, so registering an
// agent yields the Scenario's agentId.
contract IdentityRegistry is ERC721Upgradeable {
    uint256 private _nextAgentId;
    mapping(uint256 => string) private _agentURIs;

    event Registered(uint256 indexed agentId, string agentURI, address indexed owner);

    function initialize(uint256 firstAgentId) external initializer {
        __ERC721_init("ERC-8004 Agents (dry run)", "AGENT");
        _nextAgentId = firstAgentId;
    }

    function register(string calldata agentURI) external returns (uint256 agentId) {
        agentId = _nextAgentId++;
        _safeMint(msg.sender, agentId);
        _agentURIs[agentId] = agentURI;
        emit Registered(agentId, agentURI, msg.sender);
    }

    function register() external returns (uint256 agentId) {
        agentId = _nextAgentId++;
        _safeMint(msg.sender, agentId);
        emit Registered(agentId, "", msg.sender);
    }

    function tokenURI(uint256 agentId) public view override returns (string memory) {
        _requireOwned(agentId);
        return _agentURIs[agentId];
    }
}
