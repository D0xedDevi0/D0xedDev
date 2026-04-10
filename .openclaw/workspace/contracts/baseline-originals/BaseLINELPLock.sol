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

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title BaseLINELPLock
 * @author baseLINE (baseline.click)
 * @notice Time-locked LP token vault to prevent rug pulls on streamer tokens.
 * @dev When the factory creates a token + LP, the resulting LP tokens are
 *      deposited here and locked until `unlockTime`. The beneficiary (usually
 *      the token creator) can only withdraw after the lock expires.
 *
 * Security model:
 *   - Immutable beneficiary and unlock time (set at construction)
 *   - No early withdrawal — even the beneficiary must wait
 *   - SafeERC20 for all token transfers
 *   - No owner/admin keys — purely trust-minimized
 *   - Supports any ERC-20 LP token (Aerodrome, Uniswap, etc.)
 */
contract BaseLINELPLock {
    using SafeERC20 for IERC20;

    // ── Custom Errors ─────────────────────────────────────────────────
    error LockNotExpired();
    error NotBeneficiary();
    error ZeroAddress();
    error UnlockInPast();
    error NothingToWithdraw();

    // ── Events ────────────────────────────────────────────────────────
    event LPLocked(
        address indexed lpToken,
        address indexed beneficiary,
        uint256 amount,
        uint256 unlockTime
    );
    event LPWithdrawn(
        address indexed lpToken,
        address indexed beneficiary,
        uint256 amount
    );

    // ── Immutable State ───────────────────────────────────────────────

    /// @notice The LP token being locked
    address public immutable lpToken;

    /// @notice Who can withdraw after the lock expires
    address public immutable beneficiary;

    /// @notice Unix timestamp when withdrawal becomes possible
    uint256 public immutable unlockTime;

    // ── Constructor ───────────────────────────────────────────────────

    /// @param lpToken_     Address of the LP token to lock
    /// @param beneficiary_ Address that can withdraw after unlock
    /// @param unlockTime_  Unix timestamp of lock expiry
    constructor(
        address lpToken_,
        address beneficiary_,
        uint256 unlockTime_
    ) {
        if (lpToken_ == address(0)) revert ZeroAddress();
        if (beneficiary_ == address(0)) revert ZeroAddress();
        if (unlockTime_ <= block.timestamp) revert UnlockInPast();

        lpToken = lpToken_;
        beneficiary = beneficiary_;
        unlockTime = unlockTime_;
    }

    // ── Core ──────────────────────────────────────────────────────────

    /// @notice Deposit LP tokens into this lock. Anyone can deposit.
    /// @param amount Amount of LP tokens to lock
    function deposit(uint256 amount) external {
        IERC20(lpToken).safeTransferFrom(msg.sender, address(this), amount);
        emit LPLocked(lpToken, beneficiary, amount, unlockTime);
    }

    /// @notice Withdraw all LP tokens after the lock period expires.
    ///         Only callable by the beneficiary after unlockTime.
    function withdraw() external {
        if (msg.sender != beneficiary) revert NotBeneficiary();
        if (block.timestamp < unlockTime) revert LockNotExpired();

        uint256 balance = IERC20(lpToken).balanceOf(address(this));
        if (balance == 0) revert NothingToWithdraw();

        IERC20(lpToken).safeTransfer(beneficiary, balance);
        emit LPWithdrawn(lpToken, beneficiary, balance);
    }

    // ── Views ─────────────────────────────────────────────────────────

    /// @notice How many seconds remain before unlock. Returns 0 if already unlocked.
    function timeRemaining() external view returns (uint256) {
        if (block.timestamp >= unlockTime) return 0;
        return unlockTime - block.timestamp;
    }

    /// @notice Current locked LP balance.
    function lockedBalance() external view returns (uint256) {
        return IERC20(lpToken).balanceOf(address(this));
    }
}
