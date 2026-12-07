// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";

// Test-only ERC-20 for the ERC-8183 dry run: escrow needs a payment token.
// Anyone can mint: it only exists inside the in-memory dry-run chain.
contract TestToken is ERC20Upgradeable {
    function initialize() external initializer {
        __ERC20_init("Dry-run token", "DRY");
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
