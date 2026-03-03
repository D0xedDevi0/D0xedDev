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
 * @title DevioFlywheel
 * @author D0xedDev (d0xeddev.xyz)
 * @notice Deflationary flywheel: receives USDC from x402 payments, swaps a configurable
 *         percentage to $DEVIO via Aerodrome, and burns the received $DEVIO.
 *
 * Flow:
 *   1. x402 server calls `processBurn(payer, usdcAmount)` after each paid API request.
 *   2. Contract pulls `burnPercentageBps / 10000` of `usdcAmount` from the caller.
 *   3. Swaps that USDC for $DEVIO via Aerodrome volatile pool.
 *   4. Sends the received $DEVIO to `address(0xdead)` (permanent burn).
 *   5. Emits `FlywheelBurn` and updates on-chain stats.
 */
contract DevioFlywheel is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    // ── Custom Errors ─────────────────────────────────────────────────
    error ZeroAddress();
    error ZeroAmount();
    error BpsOutOfRange();
    error SwapFailed();

    // ── Constants ─────────────────────────────────────────────────────
    address public constant BURN_ADDRESS = address(0xdead);
    uint256 public constant MAX_BPS = 10_000;
    /// @notice Maximum slippage tolerance for Aerodrome swaps (5% in basis points).
    uint256 private constant SLIPPAGE_TOLERANCE_BPS = 500;

    // ── Aerodrome Router interface ─────────────────────────────────────
    struct Route {
        address from;
        address to;
        bool stable;
        address factory;
    }

    interface IAerodromeRouter {
        function swapExactTokensForTokens(
            uint256 amountIn,
            uint256 amountOutMin,
            Route[] calldata routes,
            address to,
            uint256 deadline
        ) external returns (uint256[] memory amounts);
    }

    // ── State ──────────────────────────────────────────────────────────
    IERC20 public immutable devio;
    IERC20 public immutable usdc;
    IAerodromeRouter public immutable aerodromeRouter;
    address public immutable aerodromeFactory;

    /// @notice Percentage of each USDC payment to swap-and-burn, in basis points (default 1000 = 10%).
    uint256 public burnPercentageBps;

    /// @notice Cumulative USDC processed through the flywheel (6 decimals).
    uint256 public totalUsdcProcessed;

    /// @notice Cumulative $DEVIO tokens permanently burned (18 decimals).
    uint256 public totalDevioBurned;

    /// @notice Number of individual burn operations executed.
    uint256 public burnCount;

    /// @notice Unix timestamp of the most recent burn.
    uint256 public lastBurnTimestamp;

    // ── Events ────────────────────────────────────────────────────────

    event FlywheelBurn(
        address indexed payer,
        uint256 usdcAmount,
        uint256 devioBurned,
        uint256 totalBurned
    );

    event BurnPercentageUpdated(uint256 oldBps, uint256 newBps);

    // ── Constructor ───────────────────────────────────────────────────

    /**
     * @param _devio           Address of the $DEVIO ERC-20 token.
     * @param _usdc            Address of USDC on Base (0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913).
     * @param _aerodromeRouter Aerodrome Router address on Base (0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43).
     * @param _aerodromeFactory Aerodrome Factory address on Base (0x420DD381b31aEf6683db6B902084cB0FFECe40Da).
     * @param _burnPercentageBps Initial burn percentage in basis points (e.g. 1000 = 10%).
     */
    constructor(
        address _devio,
        address _usdc,
        address _aerodromeRouter,
        address _aerodromeFactory,
        uint256 _burnPercentageBps
    ) Ownable(msg.sender) {
        if (_devio == address(0)) revert ZeroAddress();
        if (_usdc == address(0)) revert ZeroAddress();
        if (_aerodromeRouter == address(0)) revert ZeroAddress();
        if (_aerodromeFactory == address(0)) revert ZeroAddress();
        if (_burnPercentageBps == 0 || _burnPercentageBps > MAX_BPS) revert BpsOutOfRange();

        devio = IERC20(_devio);
        usdc = IERC20(_usdc);
        aerodromeRouter = IAerodromeRouter(_aerodromeRouter);
        aerodromeFactory = _aerodromeFactory;
        burnPercentageBps = _burnPercentageBps;
    }

    // ── Core logic ────────────────────────────────────────────────────

    /**
     * @notice Called by the x402 server after each successful payment.
     *         Pulls the burn-share of USDC from the caller, swaps to $DEVIO, and burns it.
     * @dev The caller must have approved this contract to spend `usdcAmount` USDC.
     *      Uses a volatile (non-stable) Aerodrome pool for the swap.
     * @param payer       End-user address that made the x402 payment (for event attribution).
     * @param usdcAmount  Full USDC payment amount in 6-decimal units.
     */
    function processBurn(address payer, uint256 usdcAmount)
        external
        nonReentrant
        whenNotPaused
    {
        if (usdcAmount == 0) revert ZeroAmount();

        uint256 burnUsdc = (usdcAmount * burnPercentageBps) / MAX_BPS;
        if (burnUsdc == 0) revert ZeroAmount();

        // Pull USDC from caller
        usdc.safeTransferFrom(msg.sender, address(this), burnUsdc);

        // Approve router to spend the USDC
        usdc.safeIncreaseAllowance(address(aerodromeRouter), burnUsdc);

        // Build Aerodrome volatile-pool route: USDC → DEVIO
        Route[] memory routes = new Route[](1);
        routes[0] = Route({
            from: address(usdc),
            to: address(devio),
            stable: false,
            factory: aerodromeFactory
        });

        // Compute a slippage-protected minimum output using historical burn data (5% tolerance).
        // Falls back to 1 wei on the first burn when no history is available yet.
        uint256 amountOutMin;
        if (totalUsdcProcessed > 0 && totalDevioBurned > 0) {
            uint256 avgDevioPerUsdcWad = (totalDevioBurned * 1e18) / totalUsdcProcessed;
            amountOutMin = (burnUsdc * avgDevioPerUsdcWad * (MAX_BPS - SLIPPAGE_TOLERANCE_BPS)) / (1e18 * MAX_BPS);
        }
        if (amountOutMin == 0) {
            amountOutMin = 1;
        }

        uint256[] memory amounts = aerodromeRouter.swapExactTokensForTokens(
            burnUsdc,
            amountOutMin,
            routes,
            address(this),
            block.timestamp + 300
        );

        uint256 devioBurned = amounts[amounts.length - 1];
        if (devioBurned == 0) revert SwapFailed();

        // Burn: send to 0xdead
        devio.safeTransfer(BURN_ADDRESS, devioBurned);

        // Update stats
        totalUsdcProcessed += burnUsdc;
        totalDevioBurned += devioBurned;
        burnCount += 1;
        lastBurnTimestamp = block.timestamp;

        emit FlywheelBurn(payer, burnUsdc, devioBurned, totalDevioBurned);
    }

    // ── Admin controls ────────────────────────────────────────────────

    /**
     * @notice Update the burn percentage.
     * @param bps New percentage in basis points (1–10000).
     */
    function setBurnPercentage(uint256 bps) external onlyOwner {
        if (bps == 0 || bps > MAX_BPS) revert BpsOutOfRange();
        emit BurnPercentageUpdated(burnPercentageBps, bps);
        burnPercentageBps = bps;
    }

    /// @notice Pause the flywheel (emergency only).
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Unpause the flywheel.
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Emergency withdrawal of any ERC-20 stuck in this contract.
     * @dev    Only callable while the flywheel is paused to prevent draining
     *         actively-needed funds during live operation.
     * @param token  Token to withdraw.
     * @param amount Amount to withdraw (0 = full balance).
     */
    function withdrawEmergency(address token, uint256 amount) external onlyOwner whenPaused {
        uint256 bal = IERC20(token).balanceOf(address(this));
        uint256 out = amount == 0 ? bal : amount;
        if (out == 0) revert ZeroAmount();
        IERC20(token).safeTransfer(owner(), out);
    }

    // ── View helpers ──────────────────────────────────────────────────

    /**
     * @notice Returns all on-chain burn statistics in a single call.
     */
    function getStats()
        external
        view
        returns (
            uint256 _totalUsdcProcessed,
            uint256 _totalDevioBurned,
            uint256 _burnCount,
            uint256 _burnPercentageBps,
            uint256 _lastBurnTimestamp
        )
    {
        return (
            totalUsdcProcessed,
            totalDevioBurned,
            burnCount,
            burnPercentageBps,
            lastBurnTimestamp
        );
    }
}
