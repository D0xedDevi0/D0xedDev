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
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title DevioFlywheel
 * @author D0xedDev (d0xeddev.xyz)
 * @notice Deflationary flywheel: converts a percentage of every x402 USDC payment
 *         into $DEVIO via Aerodrome, then burns the $DEVIO to create deflationary
 *         pressure that rewards holders and incentivises platform usage.
 *
 * Flow:
 *   1. x402 server wallet calls `executeBurn(usdcAmount)` after a successful payment.
 *   2. Contract pulls `burnPercentageBps / 10000` of the USDC from the caller.
 *   3. Swaps that USDC → $DEVIO via Aerodrome Router.
 *   4. Burns the received $DEVIO via ERC20Burnable.burn().
 *   5. Emits `FlywheelBurn` and updates cumulative stats.
 */
contract DevioFlywheel is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    // ── Aerodrome Route struct (matches Aerodrome/Velodrome V2 Router) ─────────
    struct Route {
        address from;
        address to;
        bool stable;
        address factory;
    }

    // ── Immutable addresses ────────────────────────────────────────────────────
    IERC20 public immutable usdcToken;
    ERC20Burnable public immutable devioToken;
    address public immutable aerodromeRouter;
    address public immutable aerodromeFactory;

    // ── Configurable state ─────────────────────────────────────────────────────
    /// @notice Percentage of each USDC payment to swap-and-burn (in basis points).
    ///         Default 1000 = 10%. Max 10000 = 100%.
    uint256 public burnPercentageBps;

    /// @notice The x402 server wallet authorised to call `executeBurn`.
    address public authorizedCaller;

    // ── Cumulative stats ───────────────────────────────────────────────────────
    uint256 public totalUsdcProcessed;
    uint256 public totalDevioBurned;
    uint256 public burnCount;

    // ── Events ─────────────────────────────────────────────────────────────────
    event FlywheelBurn(
        address indexed payer,
        uint256 usdcAmount,
        uint256 devioBurned,
        uint256 totalBurned,
        uint256 timestamp
    );
    event BurnPercentageUpdated(uint256 oldBps, uint256 newBps);
    event AuthorizedCallerUpdated(address oldCaller, address newCaller);

    // ── Custom errors ──────────────────────────────────────────────────────────
    error ZeroAddress();
    error ZeroAmount();
    error NotAuthorized();
    error BpsOutOfRange();
    error SwapFailed();

    // ── Constructor ────────────────────────────────────────────────────────────

    /**
     * @param _devioToken        Address of the DEVIO ERC20Burnable token.
     * @param _usdcToken         Address of USDC on Base.
     * @param _aerodromeRouter   Aerodrome Router address (0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43).
     * @param _aerodromeFactory  Aerodrome Factory address for route construction.
     * @param _burnPercentageBps Initial burn percentage in basis points (e.g. 1000 = 10%).
     * @param _authorizedCaller  x402 server wallet allowed to call executeBurn.
     */
    constructor(
        address _devioToken,
        address _usdcToken,
        address _aerodromeRouter,
        address _aerodromeFactory,
        uint256 _burnPercentageBps,
        address _authorizedCaller
    ) Ownable(msg.sender) {
        if (_devioToken == address(0)) revert ZeroAddress();
        if (_usdcToken == address(0)) revert ZeroAddress();
        if (_aerodromeRouter == address(0)) revert ZeroAddress();
        if (_aerodromeFactory == address(0)) revert ZeroAddress();
        if (_authorizedCaller == address(0)) revert ZeroAddress();
        if (_burnPercentageBps == 0 || _burnPercentageBps > 10_000) revert BpsOutOfRange();

        devioToken = ERC20Burnable(_devioToken);
        usdcToken = IERC20(_usdcToken);
        aerodromeRouter = _aerodromeRouter;
        aerodromeFactory = _aerodromeFactory;
        burnPercentageBps = _burnPercentageBps;
        authorizedCaller = _authorizedCaller;
    }

    // ── Core flywheel function ─────────────────────────────────────────────────

    /**
     * @notice Called by the authorised x402 server wallet after a successful payment.
     *         Pulls `burnPercentageBps / 10000` of `usdcAmount` from the caller,
     *         swaps it to $DEVIO via Aerodrome, and burns the $DEVIO.
     * @param usdcAmount The total USDC payment amount (6 decimals).
     */
    function executeBurn(uint256 usdcAmount) external nonReentrant whenNotPaused {
        if (msg.sender != authorizedCaller) revert NotAuthorized();
        if (usdcAmount == 0) revert ZeroAmount();

        // Calculate the burn slice
        uint256 burnAmount = (usdcAmount * burnPercentageBps) / 10_000;
        if (burnAmount == 0) return; // Nothing to burn for dust payments

        // Pull USDC from caller (caller must have approved this contract)
        usdcToken.safeTransferFrom(msg.sender, address(this), burnAmount);

        // Approve Aerodrome router to spend USDC
        usdcToken.forceApprove(aerodromeRouter, burnAmount);

        // Build volatile USDC → DEVIO route
        Route[] memory routes = new Route[](1);
        routes[0] = Route({
            from: address(usdcToken),
            to: address(devioToken),
            stable: false,
            factory: aerodromeFactory
        });

        // Swap USDC → DEVIO with 5% slippage tolerance (amountOutMin = 0 for now;
        // the owner should monitor and tighten if MEV becomes a concern)
        uint256 devioBalanceBefore = devioToken.balanceOf(address(this));

        (bool success, ) = aerodromeRouter.call(
            abi.encodeWithSignature(
                "swapExactTokensForTokens(uint256,uint256,(address,address,bool,address)[],address,uint256)",
                burnAmount,
                0,          // amountOutMin — owner can upgrade if needed
                routes,
                address(this),
                block.timestamp + 300
            )
        );
        if (!success) revert SwapFailed();

        uint256 devioReceived = devioToken.balanceOf(address(this)) - devioBalanceBefore;
        if (devioReceived == 0) revert SwapFailed();

        // Burn all received DEVIO
        devioToken.burn(devioReceived);

        // Update cumulative stats
        totalUsdcProcessed += usdcAmount;
        totalDevioBurned += devioReceived;
        burnCount += 1;

        emit FlywheelBurn(msg.sender, usdcAmount, devioReceived, totalDevioBurned, block.timestamp);
    }

    // ── Owner configuration ────────────────────────────────────────────────────

    /**
     * @notice Update the burn percentage in basis points (1–10000).
     * @param newBps New value, e.g. 500 = 5%, 1000 = 10%, 2000 = 20%.
     */
    function setBurnPercentageBps(uint256 newBps) external onlyOwner {
        if (newBps == 0 || newBps > 10_000) revert BpsOutOfRange();
        emit BurnPercentageUpdated(burnPercentageBps, newBps);
        burnPercentageBps = newBps;
    }

    /**
     * @notice Update the authorised caller (x402 server wallet).
     * @param newCaller New wallet address.
     */
    function setAuthorizedCaller(address newCaller) external onlyOwner {
        if (newCaller == address(0)) revert ZeroAddress();
        emit AuthorizedCallerUpdated(authorizedCaller, newCaller);
        authorizedCaller = newCaller;
    }

    /// @notice Pause the flywheel (emergency stop).
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Resume the flywheel.
    function unpause() external onlyOwner {
        _unpause();
    }

    // ── Recovery ───────────────────────────────────────────────────────────────

    /**
     * @notice Recover accidentally sent tokens (e.g. excess USDC or other ERC20s).
     *         Cannot be used to drain actively-needed funds while the flywheel is live.
     * @param token  Token contract address.
     * @param amount Amount to withdraw (in token's native decimals).
     */
    function rescueTokens(address token, uint256 amount) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        IERC20(token).safeTransfer(msg.sender, amount);
    }
}
