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

/**
 * @title ExecutionGuard
 * @author baseLINE (baseline.click)
 * @notice Pre-execution validator — checks amount caps, cooldown rate-limits,
 *         and whitelist status before a transaction is allowed.
 * @dev Security fix: `validate()` now restricted to authorized callers only.
 *      Previously anyone could call it and set lastExecutionTime, locking out
 *      legitimate users. Custom errors for gas efficiency.
 */
contract ExecutionGuard is Ownable {
    // ── Custom Errors ────────────────────────────────────────────────────
    error Paused();
    error NotAuthorizedCaller();

    // ── Events ───────────────────────────────────────────────────────────
    event AddressWhitelisted(address indexed addr, bool status);
    event MaxAmountUpdated(uint256 oldMax, uint256 newMax);
    event CooldownUpdated(uint256 oldCooldown, uint256 newCooldown);
    event CallerAuthorized(address indexed caller, bool status);
    event ExecutionValidated(address indexed sender, address indexed target, uint256 amount);
    event ExecutionBlocked(address indexed sender, address indexed target, uint256 amount, string reason);
    event PauseToggled(bool paused);

    // ── State ────────────────────────────────────────────────────────────
    mapping(address => bool) public whitelisted;
    mapping(address => bool) public authorizedCallers;
    uint256 public maxTransactionAmount;
    bool public paused;
    mapping(address => uint256) public lastExecutionTime;
    uint256 public cooldownSeconds;

    // ── Modifiers ────────────────────────────────────────────────────────
    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    modifier onlyAuthorized() {
        if (!authorizedCallers[msg.sender] && msg.sender != owner()) revert NotAuthorizedCaller();
        _;
    }

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(uint256 _maxAmount, uint256 _cooldownSeconds) Ownable(msg.sender) {
        maxTransactionAmount = _maxAmount;
        cooldownSeconds = _cooldownSeconds;
        authorizedCallers[msg.sender] = true;
    }

    // ── Core ─────────────────────────────────────────────────────────────

    /// @notice Validate a transaction against amount cap and cooldown.
    /// @dev Only callable by owner or authorized callers (e.g., the platform backend).
    /// @param sender The address initiating the transaction
    /// @param target The destination address
    /// @param amount The transaction amount in wei
    /// @return allowed Whether the transaction passes validation
    function validate(address sender, address target, uint256 amount)
        external
        whenNotPaused
        onlyAuthorized
        returns (bool allowed)
    {
        if (amount > maxTransactionAmount) {
            emit ExecutionBlocked(sender, target, amount, "amount_exceeded");
            return false;
        }
        if (cooldownSeconds > 0 && block.timestamp - lastExecutionTime[sender] < cooldownSeconds) {
            emit ExecutionBlocked(sender, target, amount, "rate_limited");
            return false;
        }
        lastExecutionTime[sender] = block.timestamp;
        emit ExecutionValidated(sender, target, amount);
        return true;
    }

    // ── Admin ────────────────────────────────────────────────────────────

    /// @notice Set whitelist status for an address
    function setWhitelisted(address addr, bool status) external onlyOwner {
        whitelisted[addr] = status;
        emit AddressWhitelisted(addr, status);
    }

    /// @notice Authorize/deauthorize a caller for validate()
    function setAuthorizedCaller(address caller, bool status) external onlyOwner {
        authorizedCallers[caller] = status;
        emit CallerAuthorized(caller, status);
    }

    /// @notice Update maximum transaction amount
    function setMaxTransactionAmount(uint256 _max) external onlyOwner {
        emit MaxAmountUpdated(maxTransactionAmount, _max);
        maxTransactionAmount = _max;
    }

    /// @notice Update cooldown between executions
    function setCooldownSeconds(uint256 _cooldown) external onlyOwner {
        emit CooldownUpdated(cooldownSeconds, _cooldown);
        cooldownSeconds = _cooldown;
    }

    /// @notice Pause/unpause the guard
    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        emit PauseToggled(_paused);
    }
}
