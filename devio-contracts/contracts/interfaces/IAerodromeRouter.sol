// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAerodromeRouter {
    function addLiquidityETH(
        address token,
        bool stable,
        uint256 amountTokenDesired,
        uint256 amountTokenMin,
        uint256 amountETHMin,
        address to,
        uint256 deadline
    ) external payable returns (uint256 amountToken, uint256 amountETH, uint256 liquidity);

    function poolFor(address tokenA, address tokenB, bool stable) external view returns (address pool);
}
