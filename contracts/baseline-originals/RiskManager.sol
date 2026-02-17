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
 * @title RiskManager
 * @author baseLINE (baseline.click)
 * @notice On-chain risk limiter enforcing global and per-user daily volume caps.
 *         Only authorised protocol contracts may call `checkAndRecord`.
 * @dev Security improvements:
 *      - `checkAndRecord` restricted to authorised callers only (was public — anyone could pollute volume)
 *      - Custom errors for gas efficiency
 *      - Proper multi-line formatting for readability
 */
contract RiskManager is Ownable {
    // ── Custom Errors ────────────────────────────────────────────────────
    error Paused();
    error NotAuthorizedCaller();
    error ZeroAddress();

    // ── Events ───────────────────────────────────────────────────────────
    event DailyLimitUpdated(uint256 oldLimit, uint256 newLimit);
    event PerUserLimitUpdated(uint256 oldLimit, uint256 newLimit);
    event VolumeRecorded(address indexed user, uint256 amount, uint256 dailyTotal);
    event RiskAlert(address indexed user, uint256 amount, uint8 reason);
    event EmergencyPause(address indexed triggeredBy);
    event Unpaused(address indexed triggeredBy);
    event CallerAuthorized(address indexed caller, bool authorized);

    // ── Risk alert reason codes (saves gas vs string) ────────────────────
    uint8 public constant REASON_GLOBAL_LIMIT = 1;
    uint8 public constant REASON_USER_LIMIT = 2;

    // ── State ────────────────────────────────────────────────────────────
    uint256 public dailyVolumeLimit;
    uint256 public perUserDailyLimit;
    bool public emergencyPaused;
    uint256 public currentDay;
    uint256 public currentDayVolume;

    mapping(address => uint256) public userDayVolume;
    mapping(address => uint256) public userLastDay;
    mapping(address => bool) public authorizedCallers;

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(uint256 _dailyVolumeLimit, uint256 _perUserDailyLimit) Ownable(msg.sender) {
        dailyVolumeLimit = _dailyVolumeLimit;
        perUserDailyLimit = _perUserDailyLimit;
        currentDay = block.timestamp / 1 days;
    }

    // ── Access Control ───────────────────────────────────────────────────

    /// @notice Authorize or deauthorize a contract to call `checkAndRecord`.
    /// @param caller Address of the contract to authorize
    /// @param authorized Whether to grant or revoke access
    function setAuthorizedCaller(address caller, bool authorized) external onlyOwner {
        if (caller == address(0)) revert ZeroAddress();
        authorizedCallers[caller] = authorized;
        emit CallerAuthorized(caller, authorized);
    }

    // ── Core Logic ───────────────────────────────────────────────────────

    /**
     * @notice Record a volume event and enforce daily limits.
     * @dev Only authorized protocol contracts may call this.
     * @param user The end-user whose volume is being recorded
     * @param amount The volume amount to record
     * @return allowed Whether the transaction is within limits
     */
    function checkAndRecord(address user, uint256 amount) external returns (bool allowed) {
        if (emergencyPaused) revert Paused();
        if (!authorizedCallers[msg.sender]) revert NotAuthorizedCaller();

        uint256 today = block.timestamp / 1 days;

        // Reset global day counter
        if (today > currentDay) {
            currentDay = today;
            currentDayVolume = 0;
        }

        // Reset user day counter
        if (today > userLastDay[user]) {
            userLastDay[user] = today;
            userDayVolume[user] = 0;
        }

        // Check global limit
        if (currentDayVolume + amount > dailyVolumeLimit) {
            emit RiskAlert(user, amount, REASON_GLOBAL_LIMIT);
            return false;
        }

        // Check per-user limit
        if (userDayVolume[user] + amount > perUserDailyLimit) {
            emit RiskAlert(user, amount, REASON_USER_LIMIT);
            return false;
        }

        currentDayVolume += amount;
        userDayVolume[user] += amount;

        emit VolumeRecorded(user, amount, currentDayVolume);
        return true;
    }

    // ── Admin ────────────────────────────────────────────────────────────

    /// @notice Update the global daily volume limit
    function setDailyVolumeLimit(uint256 _limit) external onlyOwner {
        emit DailyLimitUpdated(dailyVolumeLimit, _limit);
        dailyVolumeLimit = _limit;
    }

    /// @notice Update the per-user daily volume limit
    function setPerUserDailyLimit(uint256 _limit) external onlyOwner {
        emit PerUserLimitUpdated(perUserDailyLimit, _limit);
        perUserDailyLimit = _limit;
    }

    /// @notice Emergency pause — blocks all volume recording
    function triggerEmergencyPause() external onlyOwner {
        emergencyPaused = true;
        emit EmergencyPause(msg.sender);
    }

    /// @notice Resume normal operation
    function unpause() external onlyOwner {
        emergencyPaused = false;
        emit Unpaused(msg.sender);
    }
}
