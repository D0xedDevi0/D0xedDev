// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./interfaces/IAerodromeRouter.sol";

/**
 * @title MockAerodromeRouter
 * @notice Minimal mock of the Aerodrome Router for Hardhat tests.
 *         Accepts any token in, returns a fixed amount of the output token.
 */
contract MockAerodromeRouter {
    using SafeERC20 for IERC20;

    address public immutable outputToken;

    /// @notice Amount of output token returned per swap (settable for test scenarios).
    uint256 public amountOutPerSwap;

    constructor(address _outputToken) {
        outputToken = _outputToken;
        // Default: return 1000 output tokens per swap (18 decimals)
        amountOutPerSwap = 1000 * 1e18;
    }

    function setAmountOutPerSwap(uint256 amount) external {
        amountOutPerSwap = amount;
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

        // Send output token to recipient
        IERC20(outputToken).safeTransfer(to, amountOutPerSwap);
    }
}
