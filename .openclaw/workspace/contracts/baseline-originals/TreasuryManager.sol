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
 * @title TreasuryManager
 * @author baseLINE (baseline.click)
 * @notice Collects platform fees and allows owner-controlled withdrawal
 *         to the multisig vault on Base L2.
 * @dev Follows CEI (Checks-Effects-Interactions) pattern on `withdraw`.
 *      Custom errors for gas-efficient reverts.
 */
contract TreasuryManager is Ownable, ReentrancyGuard {
    // ── Custom Errors ────────────────────────────────────────────────────
    error ZeroAddress();
    error NoValueSent();
    error InsufficientBalance();
    error TransferFailed();

    // ── Events ───────────────────────────────────────────────────────────
    event FeeReceived(address indexed from, uint256 amount, string memo);
    event Withdrawal(address indexed to, uint256 amount);
    event MultisigUpdated(address indexed oldMultisig, address indexed newMultisig);

    // ── State ────────────────────────────────────────────────────────────
    address public multisigVault;
    uint256 public totalFeesCollected;
    uint256 public totalWithdrawn;

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(address _multisigVault) Ownable(msg.sender) {
        if (_multisigVault == address(0)) revert ZeroAddress();
        multisigVault = _multisigVault;
    }

    // ── Receive ──────────────────────────────────────────────────────────

    /// @notice Accept plain ETH transfers as fees
    receive() external payable {
        totalFeesCollected += msg.value;
        emit FeeReceived(msg.sender, msg.value, "");
    }

    // ── Fee Collection ───────────────────────────────────────────────────

    /// @notice Accept a fee payment with an optional memo
    /// @param memo Human-readable note (e.g., "tip", "subscription")
    function receiveFee(string calldata memo) external payable {
        if (msg.value == 0) revert NoValueSent();
        totalFeesCollected += msg.value;
        emit FeeReceived(msg.sender, msg.value, memo);
    }

    // ── Withdrawal ───────────────────────────────────────────────────────

    /// @notice Withdraw funds to the multisig vault (owner only, CEI pattern)
    /// @param amount Amount in wei to withdraw
    function withdraw(uint256 amount) external onlyOwner nonReentrant {
        if (amount > address(this).balance) revert InsufficientBalance();

        // Effects before interaction
        totalWithdrawn += amount;

        // Interaction
        (bool ok, ) = payable(multisigVault).call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Withdrawal(multisigVault, amount);
    }

    // ── Admin ────────────────────────────────────────────────────────────

    /// @notice Update the multisig vault address
    /// @param _newVault New multisig vault address
    function setMultisigVault(address _newVault) external onlyOwner {
        if (_newVault == address(0)) revert ZeroAddress();
        emit MultisigUpdated(multisigVault, _newVault);
        multisigVault = _newVault;
    }

    // ── Views ────────────────────────────────────────────────────────────

    /// @notice Get the current ETH balance held by this contract
    function balance() external view returns (uint256) {
        return address(this).balance;
    }
}
