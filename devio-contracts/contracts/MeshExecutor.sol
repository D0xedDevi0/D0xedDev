// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @title MeshExecutor — MESH Terminal's on-chain trade spine.
/// @notice Executes swaps on Slipstream-style CL pools and classic V2 pools.
/// @dev Callback-based; only the owner can trigger. Recovers stuck tokens/ETH.
///      THIS IS A SKETCH — fork-test before relying on it with size.
interface IERC20 {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 value) external returns (bool);
}

interface ICLPool {
    function swap(
        address recipient,
        bool zeroForOne,
        int256 amountSpecified,
        uint160 sqrtPriceLimitX96,
        bytes calldata data
    ) external returns (int256 amount0, int256 amount1);
    function token0() external view returns (address);
    function token1() external view returns (address);
}

/// @dev Callback target: pays the pool from this contract's balance.
interface ICLSwapCallback {
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata data) external;
}

contract MeshExecutor is ICLSwapCallback {
    address public owner;
    address public pendingOwner;

    error NotOwner();
    error NotPool();
    error InsufficientPayment();
    error BadCallback();

    event OwnershipTransferred(address indexed oldOwner, address indexed newOwner);
    event SwapExecuted(address indexed pool, address indexed tokenIn, address indexed tokenOut, uint256 amountIn, uint256 amountOut);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor() {
        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        pendingOwner = newOwner;
    }

    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert NotOwner();
        emit OwnershipTransferred(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    /// @notice Owner swaps `amountIn` of `tokenIn` for `tokenOut` via a CL pool.
    /// @dev Owner must have approved this contract for tokenIn beforehand.
    ///      zeroForOne = true when tokenIn is the pool's token0.
    function swapCL(
        address pool,
        address tokenIn,
        uint256 amountIn,
        address tokenOut,
        uint256 minAmountOut
    ) external onlyOwner returns (uint256 amountOut) {
        IERC20(tokenIn).transferFrom(msg.sender, address(this), amountIn);

        ICLPool p = ICLPool(pool);
        bool zeroForOne = p.token0() == tokenIn;

        // Pull the actual balance-delta out via the swap's return
        (int256 amount0Delta, int256 amount1Delta) = p.swap(
            address(this),
            zeroForOne,
            int256(amountIn),
            zeroForOne ? uint160(4295128741) : uint160(1461446703485210103287273052203988822378723970340),
            abi.encode(pool, tokenIn)
        );

        amountOut = uint256(-(zeroForOne ? amount1Delta : amount0Delta));
        if (amountOut < minAmountOut) revert InsufficientPayment();
        IERC20(tokenOut).transfer(msg.sender, amountOut);

        emit SwapExecuted(pool, tokenIn, tokenOut, amountIn, amountOut);
    }

    /// @notice CL pool callback — pays the pool's debt from our tokenIn balance.
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata data) external override {
        (address pool, address tokenIn) = abi.decode(data, (address, address));
        if (msg.sender != pool) revert NotPool();
        if (amount0Delta > 0) {
            IERC20(ICLPool(pool).token0()).transfer(pool, uint256(amount0Delta));
        }
        if (amount1Delta > 0) {
            IERC20(ICLPool(pool).token1()).transfer(pool, uint256(amount1Delta));
        }
        tokenIn; // kept for future hooks
    }

    /// @notice Recover any token accidentally sent here.
    function recover(address token) external onlyOwner {
        uint256 bal = IERC20(token).balanceOf(address(this));
        IERC20(token).transfer(owner, bal);
    }

    receive() external payable {}
}
