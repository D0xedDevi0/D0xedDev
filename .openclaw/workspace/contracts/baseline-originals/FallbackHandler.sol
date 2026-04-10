//  ______  ______  ______  ______  ______  ______  ______  ______
// | |__| || |__| || |__| || |__| || |__| || |__| || |__| || |__| |
// |  ()  ||  ()  ||  ()  ||  ()  ||  ()  ||  ()  ||  ()  ||  ()  |
// |______||______||______||______||______||______||______||______|
//  ______                                                  ______
// | |__| |   _                    _     ___ _   _ _____   | |__| |
// |  ()  |  | |__   __ _ ___  ___| |   |_ _| \ | | ____|  |  ()  |
// |______|  | '_ \ / _` / __|/ _ \ |    | ||  \| |  _|    |______|
//  ______   | |_) | (_| \__ \  __/ |___ | || |\  | |___    ______
// | |__| |  |_.__/ \__,_|___/\___|_____|___|_| \_|_____|  | |__| |
// |  ()  |                                                |  ()  |
// |______|                                                |______|
//  ______  ______  ______  ______  ______  ______  ______  ______
// | |__| || |__| || |__| || |__| || |__| || |__| || |__| || |__| |
// |  ()  ||  ()  ||  ()  ||  ()  ||  ()  ||  ()  ||  ()  ||  ()  |
// |______||______||______||______||______||______||______||______|
//
// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title FallbackHandler
 * @author baseLINE (baseline.click)
 * @notice Catches accidental ETH sends via receive()/fallback(), accumulates them,
 *         and lets the owner sweep funds to a treasury address.
 * @dev Added ReentrancyGuard on sweep() for defense-in-depth.
 *      Custom errors for gas efficiency on Base L2.
 */
contract FallbackHandler is Ownable, ReentrancyGuard {
    // ── Custom Errors ────────────────────────────────────────────────────
    error ZeroAddress();
    error NothingToSweep();
    error SweepFailed();

    // ── Events ───────────────────────────────────────────────────────────
    event FallbackReceived(address indexed sender, uint256 amount);
    event FundsSwept(address indexed to, uint256 amount);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);

    // ── State ────────────────────────────────────────────────────────────
    address public treasury;
    uint256 public totalReceived;

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(address _treasury) Ownable(msg.sender) {
        if (_treasury == address(0)) revert ZeroAddress();
        treasury = _treasury;
    }

    // ── Receive / Fallback ───────────────────────────────────────────────

    receive() external payable {
        unchecked { totalReceived += msg.value; }
        emit FallbackReceived(msg.sender, msg.value);
    }

    fallback() external payable {
        unchecked { totalReceived += msg.value; }
        emit FallbackReceived(msg.sender, msg.value);
    }

    // ── Core ─────────────────────────────────────────────────────────────

    /// @notice Sweep all ETH to the treasury address
    function sweep() external onlyOwner nonReentrant {
        uint256 bal = address(this).balance;
        if (bal == 0) revert NothingToSweep();
        (bool ok, ) = payable(treasury).call{value: bal}("");
        if (!ok) revert SweepFailed();
        emit FundsSwept(treasury, bal);
    }

    /// @notice Update treasury destination
    function setTreasury(address _newTreasury) external onlyOwner {
        if (_newTreasury == address(0)) revert ZeroAddress();
        emit TreasuryUpdated(treasury, _newTreasury);
        treasury = _newTreasury;
    }
}
