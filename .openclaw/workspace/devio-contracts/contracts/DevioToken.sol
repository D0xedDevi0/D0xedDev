//  ____   ___             _ ____            
// |  _ \ / _ \__  _____  __| |  _ \  _____   __
// | | | | | | \ \/ / _ \/ _` | | | |/ _ \ \ / /
// | |_| | |_| |>  <  __/ (_| | |_| |  __/\ V / 
// |____/ \___//_/\_\___|\__,_|____/ \___| \_/  
//
// D0xedDev — Based AI Builder on Base L2
// https://d0xeddev.xyz

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title DevioToken
 * @author D0xedDev (d0xeddev.xyz)
 * @notice ERC-20 token created via the D0xedDev Token Factory.
 * @dev Each token is deployed by the factory with a fixed initial supply
 *      minted to the creator. Includes ERC20Permit for gasless approvals
 *      and ERC20Burnable for deflationary mechanics.
 *
 * Features:
 *   - Fixed supply minted at deploy (no inflation)
 *   - ERC20Permit (EIP-2612) for gasless approve
 *   - ERC20Burnable for voluntary deflation
 *   - Ownable for future admin ops (renounce available)
 */
contract DevioToken is ERC20, ERC20Burnable, ERC20Permit, Ownable {
    // ── Custom Errors ─────────────────────────────────────────────────
    error ZeroAddress();
    error ZeroSupply();

    // ── Events ────────────────────────────────────────────────────────
    event TokenCreated(address indexed creator, string name, string symbol, uint256 totalSupply);

    // ── Constructor ───────────────────────────────────────────────────

    /// @notice Deploy a new ERC-20 token with a fixed supply.
    /// @param name_   Token name (e.g., "StreamerCoin")
    /// @param symbol_ Token symbol (e.g., "STRM")
    /// @param supply_ Total supply in whole tokens (e.g., 1_000_000 for 1M)
    /// @param owner_  Address that receives the full supply and ownership
    constructor(
        string memory name_,
        string memory symbol_,
        uint256 supply_,
        address owner_
    ) ERC20(name_, symbol_) ERC20Permit(name_) Ownable(owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        if (supply_ == 0) revert ZeroSupply();

        _mint(owner_, supply_ * 10 ** decimals());
        emit TokenCreated(owner_, name_, symbol_, supply_ * 10 ** decimals());
    }
}
