//  ____   ___             _ ____            
// |  _ \ / _ \__  _____  __| |  _ \  _____   __
// | | | | | | \ \/ / _ \/ _` | | | |/ _ \ \ / /
// | |_| | |_| |>  <  __/ (_| | |_| |  __/\ V / 
// |____/ \___//_/\_\___|\__,_|____/ \___| \_/  
//
// D0xedDev — Based AI Builder on Base L2
// https://d0xeddev.xyz

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title DevioStaking
 * @author D0xedDev (d0xeddev.xyz)
 * @notice Agents stake $DEVIO tokens to earn boosted visibility in the D0xedDev Agent Hub
 *         registry. Higher stake tiers unlock larger boost multipliers (1x–3x).
 *
 * Boost tiers (based on staked balance):
 *   < 1,000 DEVIO     → 1x  (no boost)
 *   1,000–9,999 DEVIO → 1.5x
 *   10,000–99,999 DEVIO → 2x
 *   ≥ 100,000 DEVIO   → 3x
 *
 * Cooldown:
 *   Unstaking requires a 7-day cooldown to prevent gaming.
 *   Call `startUnstake` to begin the cooldown, then `unstake` after 7 days.
 */
contract DevioStaking is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ── Custom Errors ─────────────────────────────────────────────────
    error ZeroAddress();
    error ZeroAmount();
    error InsufficientStake();
    error CooldownNotStarted();
    error CooldownNotElapsed();
    error NoPendingUnstake();

    // ── Constants ─────────────────────────────────────────────────────
    uint256 public constant COOLDOWN_PERIOD = 7 days;

    /// @dev Tier thresholds (18-decimal DEVIO amounts).
    uint256 public constant TIER1_THRESHOLD = 1_000 * 1e18;
    uint256 public constant TIER2_THRESHOLD = 10_000 * 1e18;
    uint256 public constant TIER3_THRESHOLD = 100_000 * 1e18;

    /// @dev Boost multipliers stored as fixed-point values scaled by 1e18.
    uint256 public constant BOOST_1X  = 1e18;            // 1.0x
    uint256 public constant BOOST_15X = 15e17;           // 1.5x
    uint256 public constant BOOST_2X  = 2e18;            // 2.0x
    uint256 public constant BOOST_3X  = 3e18;            // 3.0x

    // ── State ──────────────────────────────────────────────────────────
    IERC20 public immutable devio;

    struct StakeInfo {
        /// @notice Current staked amount.
        uint256 amount;
        /// @notice Timestamp of first stake (updated on each additional stake).
        uint256 stakedAt;
        /// @notice Amount queued for withdrawal (after cooldown starts).
        uint256 pendingUnstake;
        /// @notice Timestamp when the cooldown for `pendingUnstake` started.
        uint256 cooldownStartedAt;
    }

    mapping(address => StakeInfo) private _stakes;

    /// @notice Total $DEVIO currently staked in the contract.
    uint256 public totalStaked;

    // ── Events ────────────────────────────────────────────────────────
    event Staked(address indexed agent, uint256 amount, uint256 totalStake);
    event CooldownStarted(address indexed agent, uint256 amount, uint256 unlockAt);
    event Unstaked(address indexed agent, uint256 amount);

    // ── Constructor ───────────────────────────────────────────────────

    /**
     * @param _devio Address of the $DEVIO ERC-20 token.
     */
    constructor(address _devio) Ownable(msg.sender) {
        if (_devio == address(0)) revert ZeroAddress();
        devio = IERC20(_devio);
    }

    // ── Core logic ────────────────────────────────────────────────────

    /**
     * @notice Stake $DEVIO tokens to boost hub registry visibility.
     * @param amount Amount of $DEVIO to stake (18-decimal units).
     */
    function stake(uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) revert ZeroAmount();

        devio.safeTransferFrom(msg.sender, address(this), amount);

        StakeInfo storage s = _stakes[msg.sender];
        s.amount += amount;
        if (s.stakedAt == 0) {
            s.stakedAt = block.timestamp;
        }
        totalStaked += amount;

        emit Staked(msg.sender, amount, s.amount);
    }

    /**
     * @notice Begin the 7-day cooldown to unstake tokens.
     * @dev    Initiates the cooldown. After 7 days, call `unstake` to withdraw.
     * @param amount Amount of $DEVIO to queue for withdrawal.
     */
    function startUnstake(uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) revert ZeroAmount();
        StakeInfo storage s = _stakes[msg.sender];
        if (s.amount < amount) revert InsufficientStake();

        s.amount -= amount;
        s.pendingUnstake += amount;
        s.cooldownStartedAt = block.timestamp;

        uint256 unlockAt = block.timestamp + COOLDOWN_PERIOD;
        emit CooldownStarted(msg.sender, amount, unlockAt);
    }

    /**
     * @notice Withdraw tokens after the 7-day cooldown has elapsed.
     */
    function unstake() external nonReentrant whenNotPaused {
        StakeInfo storage s = _stakes[msg.sender];
        if (s.pendingUnstake == 0) revert NoPendingUnstake();
        if (s.cooldownStartedAt == 0) revert CooldownNotStarted();
        if (block.timestamp < s.cooldownStartedAt + COOLDOWN_PERIOD) revert CooldownNotElapsed();

        uint256 amount = s.pendingUnstake;
        s.pendingUnstake = 0;
        s.cooldownStartedAt = 0;
        totalStaked -= amount;

        devio.safeTransfer(msg.sender, amount);

        emit Unstaked(msg.sender, amount);
    }

    // ── View helpers ──────────────────────────────────────────────────

    /**
     * @notice Returns the stake information for an agent.
     * @param agent Address to query.
     * @return amount        Currently staked balance.
     * @return stakedAt      Timestamp of the first stake.
     * @return pendingUnstake Amount in cooldown.
     * @return cooldownStartedAt Timestamp the cooldown began.
     */
    function getStake(address agent)
        external
        view
        returns (
            uint256 amount,
            uint256 stakedAt,
            uint256 pendingUnstake,
            uint256 cooldownStartedAt
        )
    {
        StakeInfo storage s = _stakes[agent];
        return (s.amount, s.stakedAt, s.pendingUnstake, s.cooldownStartedAt);
    }

    /**
     * @notice Returns the boost multiplier for an agent based on their staked balance.
     * @param agent Address to query.
     * @return multiplier Fixed-point multiplier scaled by 1e18 (e.g. 1e18 = 1x, 2e18 = 2x).
     */
    function getBoostMultiplier(address agent) external view returns (uint256 multiplier) {
        uint256 staked = _stakes[agent].amount;
        if (staked >= TIER3_THRESHOLD) return BOOST_3X;
        if (staked >= TIER2_THRESHOLD) return BOOST_2X;
        if (staked >= TIER1_THRESHOLD) return BOOST_15X;
        return BOOST_1X;
    }

    // ── Admin controls ────────────────────────────────────────────────

    /// @notice Pause staking operations (emergency only).
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Unpause staking operations.
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Emergency withdrawal of all staked $DEVIO to the owner.
     * @dev    Only callable while paused to prevent misuse during normal operation.
     */
    function emergencyWithdraw() external onlyOwner whenPaused {
        uint256 balance = devio.balanceOf(address(this));
        if (balance == 0) revert ZeroAmount();
        devio.safeTransfer(owner(), balance);
    }
}
