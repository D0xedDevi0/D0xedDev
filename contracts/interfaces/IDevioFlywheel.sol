// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IDevioFlywheel
 * @author D0xedDev (d0xeddev.xyz)
 * @notice Interface for the DevioFlywheel deflationary burn orchestrator.
 */
interface IDevioFlywheel {
    // ── Events ────────────────────────────────────────────────────────

    event FlywheelBurn(
        address indexed payer,
        uint256 usdcAmount,
        uint256 devioBurned,
        uint256 totalBurned
    );

    event BurnPercentageUpdated(uint256 oldBps, uint256 newBps);

    // ── Core logic ────────────────────────────────────────────────────

    /**
     * @notice Trigger a swap-and-burn for a given USDC payment amount.
     * @param payer      The end-user address that made the x402 payment.
     * @param usdcAmount Full USDC payment amount (6-decimal units).
     */
    function processBurn(address payer, uint256 usdcAmount) external;

    // ── Admin ─────────────────────────────────────────────────────────

    /**
     * @notice Update the burn percentage (owner only).
     * @param bps New value in basis points (1–10000).
     */
    function setBurnPercentage(uint256 bps) external;

    /// @notice Pause the flywheel (emergency stop).
    function pause() external;

    /// @notice Unpause the flywheel.
    function unpause() external;

    /**
     * @notice Emergency withdrawal of stuck ERC-20 tokens.
     * @param token  Token address.
     * @param amount Amount to withdraw (0 = full balance).
     */
    function withdrawEmergency(address token, uint256 amount) external;

    // ── Views ─────────────────────────────────────────────────────────

    function burnPercentageBps() external view returns (uint256);
    function totalUsdcProcessed() external view returns (uint256);
    function totalDevioBurned() external view returns (uint256);
    function burnCount() external view returns (uint256);
    function lastBurnTimestamp() external view returns (uint256);

    /**
     * @notice Returns all burn stats in a single call.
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
        );
}
