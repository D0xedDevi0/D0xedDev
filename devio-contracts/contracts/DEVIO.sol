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
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title DEVIO
 * @author D0xedDev (d0xeddev.xyz)
 * @notice D0xedDev's native token for x402 payments, governance, and incentives.
 * @dev Fair-launch ERC20 with burning capability and governance vote-weight snapshots.
 *
 * Token Details:
 * - Name:         D0xedDev's DEVIO Token
 * - Symbol:       DEVIO
 * - Decimals:     18
 * - Total Supply: 1,000,000,000 (1B, fixed — no additional minting)
 * - Network:      Base L2 Mainnet
 *
 * Distribution:
 * - 40% Community Rewards (agent earnings, staking, referrals)
 * - 30% Treasury (Uniswap liquidity, reserves, growth fund)
 * - 20% Team (4-year vesting cliff)
 * - 10% Seed Investors (1-year cliff, 2-year vesting)
 *
 * Mechanics:
 * - Burnable:      Users can permanently remove tokens from supply
 * - ERC20Votes:    On-chain vote-weight checkpoints (for DAO governance in Phase 10)
 * - ERC20Permit:   Gasless approvals (EIP-2612)
 * - Vesting:       Linear vesting schedules with cliff for team / seed investors
 * - Pausable:      Emergency pause that the owner can trigger; DAO governance can unpause
 * - No mint:       Supply is absolute — no inflation possible after deploy
 * - Ownable:       Owner can transfer to DAO governance contract (Phase 10)
 */
contract DEVIO is ERC20, ERC20Burnable, ERC20Permit, ERC20Votes, Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    // ── Custom Errors ─────────────────────────────────────────────────
    error ZeroAddress();
    error ZeroAmount();
    error CliffExceedsVesting();
    error ScheduleAlreadyExists();
    error NoVestingSchedule();
    error NotAuthorized();
    error NoTokensReleasable();
    error InsufficientOwnerBalance();
    error CannotWithdrawVestingToken();

    // ── Constants ─────────────────────────────────────────────────────

    /// @notice Fixed total supply: 1,000,000,000 DEVIO (18 decimals).
    uint256 public constant TOTAL_SUPPLY = 1_000_000_000 * 10 ** 18;

    // ── Vesting ───────────────────────────────────────────────────────

    struct VestingSchedule {
        uint256 totalAmount;      // total tokens locked for this beneficiary
        uint256 releasedAmount;   // tokens already released
        uint256 startTime;        // unix timestamp when vesting began
        uint256 cliffDuration;    // seconds before first release
        uint256 vestingDuration;  // total vesting period in seconds
    }

    /// @notice Vesting schedule for each beneficiary.
    mapping(address => VestingSchedule) public vestingSchedules;

    /// @notice Ordered list of all vesting beneficiaries.
    address[] public vestingBeneficiaries;

    // ── Events ────────────────────────────────────────────────────────

    event VestingScheduleCreated(
        address indexed beneficiary,
        uint256 amount,
        uint256 cliffDuration,
        uint256 vestingDuration
    );
    event TokensReleased(address indexed beneficiary, uint256 amount);

    /// @notice Emitted when the owner pauses all token transfers.
    event TokensPaused(address indexed account);
    /// @notice Emitted when the owner unpauses token transfers.
    event TokensUnpaused(address indexed account);
    /// @notice Emitted when a vesting schedule is created or updated.
    event VestingUpdated(address indexed beneficiary, uint256 totalAmount, uint256 cliffDuration, uint256 vestingDuration);
    /// @notice Emitted when the owner recovers accidentally sent tokens.
    event EmergencyWithdraw(address indexed token, address indexed recipient, uint256 amount);

    // ── Constructor ───────────────────────────────────────────────────

    /// @notice Deploy DEVIO and mint the full 1B supply to `initialOwner`.
    /// @param initialOwner Address that receives all tokens and contract ownership.
    constructor(address initialOwner)
        ERC20("D0xedDev's DEVIO Token", "DEVIO")
        ERC20Permit("D0xedDev's DEVIO Token")
        Ownable(initialOwner)
    {
        if (initialOwner == address(0)) revert ZeroAddress();
        _mint(initialOwner, TOTAL_SUPPLY);
    }

    // ── Vesting ───────────────────────────────────────────────────────

    /**
     * @notice Create a linear vesting schedule for a team member or investor.
     * @dev Transfers `amount` tokens from the owner to this contract to lock them.
     *      Only one schedule per beneficiary is allowed.
     * @param beneficiary   Wallet that will receive the vested tokens.
     * @param amount        Total tokens to vest (in wei, 18 decimals).
     * @param cliffMonths   Number of months before the first release.
     * @param vestingMonths Total vesting duration in months (must be >= cliffMonths).
     */
    function createVestingSchedule(
        address beneficiary,
        uint256 amount,
        uint256 cliffMonths,
        uint256 vestingMonths
    ) external onlyOwner nonReentrant {
        if (beneficiary == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (cliffMonths > vestingMonths) revert CliffExceedsVesting();
        if (vestingSchedules[beneficiary].totalAmount != 0) revert ScheduleAlreadyExists();
        if (balanceOf(msg.sender) < amount) revert InsufficientOwnerBalance();

        // Lock tokens in this contract for the duration of vesting.
        _transfer(msg.sender, address(this), amount);

        uint256 cliff = cliffMonths * 30 days;
        uint256 duration = vestingMonths * 30 days;

        vestingSchedules[beneficiary] = VestingSchedule({
            totalAmount: amount,
            releasedAmount: 0,
            startTime: block.timestamp,
            cliffDuration: cliff,
            vestingDuration: duration
        });

        vestingBeneficiaries.push(beneficiary);

        emit VestingScheduleCreated(beneficiary, amount, cliff, duration);
        emit VestingUpdated(beneficiary, amount, cliff, duration);
    }

    /**
     * @notice Release all currently vested tokens to `beneficiary`.
     * @dev Can be called by the beneficiary or the contract owner.
     * @param beneficiary Address whose vested tokens to release.
     */
    function releaseVestedTokens(address beneficiary) external nonReentrant {
        if (vestingSchedules[beneficiary].totalAmount == 0) revert NoVestingSchedule();
        if (msg.sender != beneficiary && msg.sender != owner()) revert NotAuthorized();

        uint256 releasable = _calculateReleasableAmount(beneficiary);
        if (releasable == 0) revert NoTokensReleasable();

        vestingSchedules[beneficiary].releasedAmount += releasable;
        _transfer(address(this), beneficiary, releasable);

        emit TokensReleased(beneficiary, releasable);
    }

    /**
     * @notice Returns the number of tokens currently releasable for a beneficiary.
     * @param beneficiary Address to query.
     */
    function getReleasableAmount(address beneficiary) external view returns (uint256) {
        return _calculateReleasableAmount(beneficiary);
    }

    /**
     * @notice Returns the total number of vesting beneficiaries.
     */
    function getVestingBeneficiaryCount() external view returns (uint256) {
        return vestingBeneficiaries.length;
    }

    // ── Pause ─────────────────────────────────────────────────────────

    /// @notice Pause all token transfers (emergency use only).
    /// @dev Emits both OpenZeppelin's `Paused` event and the DEVIO-specific `TokensPaused` event.
    function pause() external onlyOwner {
        _pause();
        emit TokensPaused(msg.sender);
    }

    /// @notice Unpause token transfers.
    /// @dev Emits both OpenZeppelin's `Unpaused` event and the DEVIO-specific `TokensUnpaused` event.
    function unpause() external onlyOwner {
        _unpause();
        emit TokensUnpaused(msg.sender);
    }

    // ── Emergency Withdrawal ──────────────────────────────────────────

    /**
     * @notice Recover ERC-20 tokens accidentally sent to this contract.
     * @dev DEVIO tokens (this contract's own token) cannot be withdrawn because
     *      they are locked for vesting beneficiaries.
     * @param token     Address of the ERC-20 token to recover.
     * @param amount    Amount of tokens to withdraw (in wei).
     */
    function emergencyWithdraw(address token, uint256 amount) external onlyOwner nonReentrant {
        if (token == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (token == address(this)) revert CannotWithdrawVestingToken();
        address recipient = owner();
        IERC20(token).safeTransfer(recipient, amount);
        emit EmergencyWithdraw(token, recipient, amount);
    }

    // ── Internal helpers ──────────────────────────────────────────────

    /// @dev Linear vesting with cliff. Returns tokens vested but not yet released.
    function _calculateReleasableAmount(address beneficiary) internal view returns (uint256) {
        VestingSchedule storage s = vestingSchedules[beneficiary];
        if (s.totalAmount == 0) return 0;

        // Before cliff: nothing is unlocked.
        if (block.timestamp < s.startTime + s.cliffDuration) return 0;

        // After full vesting period: everything remaining is unlocked.
        if (block.timestamp >= s.startTime + s.vestingDuration) {
            return s.totalAmount - s.releasedAmount;
        }

        // Linear unlock proportional to elapsed time.
        uint256 elapsed = block.timestamp - s.startTime;
        uint256 vested = (s.totalAmount * elapsed) / s.vestingDuration;
        return vested - s.releasedAmount;
    }

    // ── Overrides required by Solidity ────────────────────────────────

    /**
     * @dev Hook into every token transfer/mint/burn.
     *      Enforces the pause and maintains ERC20Votes checkpoints.
     */
    function _update(address from, address to, uint256 value)
        internal
        override(ERC20, ERC20Votes)
        whenNotPaused
    {
        super._update(from, to, value);
    }

    /**
     * @dev Required to resolve the `nonces` ambiguity between ERC20Permit and Nonces.
     */
    function nonces(address owner_)
        public
        view
        override(ERC20Permit, Nonces)
        returns (uint256)
    {
        return super.nonces(owner_);
    }
}
