// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./interfaces/IAerodromeRouter.sol";

/**
 * @title MockAerodromeRouterFull
 * @notice Full mock of Aerodrome Router for factory tests.
 *         Implements addLiquidityETH, poolFor, and swapExactTokensForTokens.
 *         The LP token is the outputToken itself (simulates pool address = LP token).
 */
contract MockAerodromeRouterFull {
    using SafeERC20 for IERC20;

    address public immutable outputToken; // acts as both LP token and swap output

    uint256 public amountOutPerSwap;

    constructor(address _outputToken) {
        outputToken = _outputToken;
        amountOutPerSwap = 1000 * 1e18;
    }

    function setAmountOutPerSwap(uint256 amount) external {
        amountOutPerSwap = amount;
    }

    /// @notice Simulates ETH + token LP creation.
    ///         Pulls tokens from caller, returns LP tokens (outputToken) to `to`.
    function addLiquidityETH(
        address token,
        bool /* stable */,
        uint256 amountTokenDesired,
        uint256 /* amountTokenMin */,
        uint256 /* amountETHMin */,
        address to,
        uint256 /* deadline */
    ) external payable returns (uint256 amountToken, uint256 amountETH, uint256 liquidity) {
        // Pull the token from caller (factory)
        IERC20(token).transferFrom(msg.sender, address(this), amountTokenDesired);

        amountToken  = amountTokenDesired;
        amountETH    = msg.value;
        liquidity    = 1000 * 1e18; // fixed LP amount

        // Send LP tokens to `to` (the factory)
        IERC20(outputToken).safeTransfer(to, liquidity);
    }

    /// @notice Returns outputToken as the pool address (LP token address).
    function poolFor(
        address /* tokenA */,
        address /* tokenB */,
        bool /* stable */
    ) external view returns (address pool) {
        return outputToken;
    }

    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 /* amountOutMin */,
        IAerodromeRouter.Route[] calldata /* routes */,
        address to,
        uint256 /* deadline */
    ) external returns (uint256[] memory amounts) {
        amounts = new uint256[](2);
        amounts[0] = amountIn;
        amounts[1] = amountOutPerSwap;
        IERC20(outputToken).safeTransfer(to, amountOutPerSwap);
    }

    receive() external payable {}
}
