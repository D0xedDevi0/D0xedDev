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

import "./BaseLINEToken.sol";
import "./BaseLINELPLock.sol";
import "./interfaces/IAerodromeRouter.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title BaseLINETokenFactory
 * @author baseLINE (baseline.click)
 * @notice Factory for deploying ERC-20 streamer tokens on Base L2 with
 *         automatic Aerodrome LP creation and timelock-locked liquidity.
 * @dev Streamers call `createToken()` to:
 *      1. Deploy a new BaseLINEToken (fixed supply)
 *      2. Allocate a creator-chosen % of supply to LP
 *      3. Pair with ETH via Aerodrome Router (volatile pool)
 *      4. Lock LP tokens in a per-token BaseLINELPLock contract
 *      5. Send remaining tokens to the creator
 *
 *      msg.value = creationFee + LP ETH (all ETH above fee goes to LP).
 *
 * Security model:
 *   - ReentrancyGuard on createToken (prevent re-entrancy during deploy)
 *   - Per-creator token limit (default: 5)
 *   - Enforced LP percentage bounds (MIN_LP_BPS=500 / MAX_LP_BPS=8000)
 *   - LP tokens locked in immutable BaseLINELPLock (no early withdrawal)
 *   - Optional creation fee (collectable by factory owner)
 *   - Owner can pause creation (emergency shutdown)
 *   - All tokens are independently Ownable (creator == owner)
 */
contract BaseLINETokenFactory is Ownable, ReentrancyGuard {
    // ── Custom Errors ─────────────────────────────────────────────────
    error CreationPaused();
    error InsufficientFee();
    error TokenLimitExceeded();
    error EmptyName();
    error EmptySymbol();
    error ZeroSupply();
    error WithdrawFailed();
    error InvalidLpBps();
    error NoEthForLP();
    error LPCreationFailed();
    error NothingToClaim();
    error RefundTransferFailed();

    // ── Events ────────────────────────────────────────────────────────
    event TokenDeployed(
        address indexed creator,
        address indexed tokenAddress,
        string name,
        string symbol,
        uint256 totalSupply
    );
    event LiquidityAdded(
        address indexed tokenAddress,
        address indexed lpLock,
        uint256 tokenAmount,
        uint256 ethAmount,
        uint256 lpTokens,
        uint256 unlockTime
    );
    event CreationFeeUpdated(uint256 oldFee, uint256 newFee);
    event MaxTokensPerCreatorUpdated(uint256 oldMax, uint256 newMax);
    event LpLockDurationUpdated(uint256 oldDuration, uint256 newDuration);
    event Paused(bool paused);

    /// @notice Emitted when a caller's ETH refund could not be delivered
    ///         and was escrowed for a later claimRefund().
    event RefundEscrowed(address indexed to, uint256 amount);

    // ── Constants ─────────────────────────────────────────────────────

    /// @notice Minimum LP allocation: 5% (500 basis points)
    uint256 public constant MIN_LP_BPS = 500;

    /// @notice Maximum LP allocation: 80% (8000 basis points)
    uint256 public constant MAX_LP_BPS = 8000;

    /// @notice BPS denominator (100% = 10000)
    uint256 public constant BPS_DENOMINATOR = 10000;

    // ── Immutable State ───────────────────────────────────────────────

    /// @notice Aerodrome Router address on Base
    IAerodromeRouter public immutable aerodromeRouter;

    /// @notice WETH address on Base (0x4200000000000000000000000000000000000006)
    address public immutable weth;

    // ── Mutable State ─────────────────────────────────────────────────

    /// @notice Fee in wei to create a token (0 = free)
    uint256 public creationFee;

    /// @notice Maximum tokens each creator can deploy
    uint256 public maxTokensPerCreator;

    /// @notice Duration in seconds that LP tokens are locked (default: 180 days)
    uint256 public lpLockDuration;

    /// @notice Whether token creation is paused
    bool public paused;

    /// @notice All tokens deployed by this factory
    address[] public deployedTokens;

    /// @notice Tokens deployed by a specific creator
    mapping(address => address[]) public tokensByCreator;

    /// @notice ETH owed to callers whose best-effort refund failed.
    ///         Never lost — claimable at any time via claimRefund().
    mapping(address => uint256) public pendingRefunds;

    /// @notice LP lock contract for each deployed token
    mapping(address => address) public lpLocks;

    // ── Constructor ───────────────────────────────────────────────────

    /// @param creationFee_    Initial fee in wei (0 = free)
    /// @param maxPerCreator_  Max tokens per creator (e.g., 5)
    /// @param router_         Aerodrome Router address
    /// @param weth_           WETH address on Base
    /// @param lpLockDuration_ LP lock duration in seconds (e.g., 180 days = 15552000)
    constructor(
        uint256 creationFee_,
        uint256 maxPerCreator_,
        address router_,
        address weth_,
        uint256 lpLockDuration_
    ) Ownable(msg.sender) {
        creationFee = creationFee_;
        maxTokensPerCreator = maxPerCreator_;
        aerodromeRouter = IAerodromeRouter(router_);
        weth = weth_;
        lpLockDuration = lpLockDuration_;
    }

    // ── Core ──────────────────────────────────────────────────────────

    /// @notice Deploy a new ERC-20 token with automatic Aerodrome LP.
    ///
    ///         msg.value must cover creationFee + ETH for LP pairing.
    ///         The factory deploys the token, allocates `lpBps` basis points
    ///         of supply to the LP, pairs with remaining ETH via Aerodrome,
    ///         then locks LP tokens in a BaseLINELPLock contract.
    ///
    /// @param name_  Token name (e.g., "StreamerCoin")
    /// @param symbol_ Token symbol (e.g., "STRM")
    /// @param supply_ Total supply in whole tokens (minted to this factory)
    /// @param lpBps  LP allocation in basis points (500–8000, i.e., 5%–80%)
    /// @return tokenAddress The deployed token contract address
    /// @return lpLockAddress The LP lock contract address
    function createToken(
        string calldata name_,
        string calldata symbol_,
        uint256 supply_,
        uint256 lpBps
    ) external payable nonReentrant returns (address tokenAddress, address lpLockAddress) {
        // ── Validation ────────────────────────────────────────────────
        if (paused) revert CreationPaused();
        if (bytes(name_).length == 0) revert EmptyName();
        if (bytes(symbol_).length == 0) revert EmptySymbol();
        if (supply_ == 0) revert ZeroSupply();
        if (lpBps < MIN_LP_BPS || lpBps > MAX_LP_BPS) revert InvalidLpBps();
        if (tokensByCreator[msg.sender].length >= maxTokensPerCreator) revert TokenLimitExceeded();

        // Separate creation fee from LP ETH
        uint256 ethForLP = msg.value - creationFee;
        if (msg.value < creationFee) revert InsufficientFee();
        if (ethForLP == 0) revert NoEthForLP();

        // ── Deploy Token ──────────────────────────────────────────────
        // Mint full supply to THIS factory so we can split it
        BaseLINEToken token = new BaseLINEToken(name_, symbol_, supply_, address(this));
        tokenAddress = address(token);

        uint256 totalMinted = token.totalSupply();
        uint256 lpTokenAmount = (totalMinted * lpBps) / BPS_DENOMINATOR;

        // ── Approve Router ────────────────────────────────────────────
        token.approve(address(aerodromeRouter), lpTokenAmount);

        // ── Add Liquidity via Aerodrome ───────────────────────────────
        // stable=false → volatile pool (x*y=k), appropriate for a new token
        // amountTokenMin = 95% of desired (5% slippage tolerance on first add)
        // amountETHMin = 95% of sent ETH
        uint256 deadline = block.timestamp + 300; // 5 minute deadline
        (uint256 amountToken, uint256 amountETH, uint256 liquidity) = aerodromeRouter
            .addLiquidityETH{value: ethForLP}(
                tokenAddress,
                false,                               // volatile pool
                lpTokenAmount,                        // amountTokenDesired
                (lpTokenAmount * 95) / 100,           // amountTokenMin (5% slippage)
                (ethForLP * 95) / 100,                // amountETHMin (5% slippage)
                address(this),                        // LP tokens come to factory first
                deadline
            );
        if (liquidity == 0) revert LPCreationFailed();

        // ── Lock LP Tokens ────────────────────────────────────────────
        uint256 unlockTime = block.timestamp + lpLockDuration;

        // Resolve the LP token address (Aerodrome pool address = LP token)
        address lpTokenAddr = aerodromeRouter.poolFor(tokenAddress, weth, false);

        BaseLINELPLock lpLock = new BaseLINELPLock(lpTokenAddr, msg.sender, unlockTime);
        lpLockAddress = address(lpLock);
        lpLocks[tokenAddress] = lpLockAddress;

        // Transfer LP tokens from factory → lock contract
        IERC20(lpTokenAddr).approve(lpLockAddress, liquidity);
        lpLock.deposit(liquidity);

        // ── Transfer remaining tokens to creator ──────────────────────
        // Any leftover tokens from rounding or slippage go to creator too
        uint256 remainingTokens = token.balanceOf(address(this));
        if (remainingTokens > 0) {
            token.transfer(msg.sender, remainingTokens);
        }

        // Transfer token ownership to creator
        token.transferOwnership(msg.sender);

        // ── Refund excess ETH if router didn't use it all ─────────────
        uint256 ethRefund = ethForLP - amountETH;
        if (ethRefund > 0) {
            // Never revert: the LP is already created, so failing the whole
            // transaction would be strictly worse for the caller. But a failed
            // refund must not silently destroy their ETH either — the old
            // `sent;` statement discarded that failure. Escrow it instead.
            (bool sent, ) = msg.sender.call{value: ethRefund}("");
            if (!sent) {
                pendingRefunds[msg.sender] += ethRefund;
                emit RefundEscrowed(msg.sender, ethRefund);
            }
        }

        // ── Bookkeeping ───────────────────────────────────────────────
        deployedTokens.push(tokenAddress);
        tokensByCreator[msg.sender].push(tokenAddress);

        emit TokenDeployed(msg.sender, tokenAddress, name_, symbol_, totalMinted);
        emit LiquidityAdded(tokenAddress, lpLockAddress, amountToken, amountETH, liquidity, unlockTime);
    }

    /// @notice Claim ETH that could not be delivered during createToken().
    /// @dev A failed refund is escrowed, never lost. Deliberately not
    ///      owner-gated: this ETH belongs to the caller, not the protocol.
    function claimRefund() external nonReentrant {
        uint256 amount = pendingRefunds[msg.sender];
        if (amount == 0) revert NothingToClaim();

        // Effects before interaction.
        pendingRefunds[msg.sender] = 0;

        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert RefundTransferFailed();
    }

    // ── Views ─────────────────────────────────────────────────────────

    /// @notice Total number of tokens deployed by this factory.
    function totalDeployed() external view returns (uint256) {
        return deployedTokens.length;
    }

    /// @notice Get all tokens deployed by a specific creator.
    function getTokensByCreator(address creator) external view returns (address[] memory) {
        return tokensByCreator[creator];
    }

    /// @notice Get number of tokens deployed by a specific creator.
    function creatorTokenCount(address creator) external view returns (uint256) {
        return tokensByCreator[creator].length;
    }

    /// @notice Get the LP lock contract for a token.
    function getLpLock(address tokenAddress) external view returns (address) {
        return lpLocks[tokenAddress];
    }

    // ── Admin ─────────────────────────────────────────────────────────

    /// @notice Update the creation fee. Only callable by factory owner.
    function setCreationFee(uint256 newFee) external onlyOwner {
        uint256 oldFee = creationFee;
        creationFee = newFee;
        emit CreationFeeUpdated(oldFee, newFee);
    }

    /// @notice Update the max tokens per creator. Only callable by factory owner.
    function setMaxTokensPerCreator(uint256 newMax) external onlyOwner {
        uint256 oldMax = maxTokensPerCreator;
        maxTokensPerCreator = newMax;
        emit MaxTokensPerCreatorUpdated(oldMax, newMax);
    }

    /// @notice Update LP lock duration for future tokens. Only callable by factory owner.
    ///         Does NOT affect already-locked tokens.
    function setLpLockDuration(uint256 newDuration) external onlyOwner {
        uint256 oldDuration = lpLockDuration;
        lpLockDuration = newDuration;
        emit LpLockDurationUpdated(oldDuration, newDuration);
    }

    /// @notice Pause or unpause token creation. Only callable by factory owner.
    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit Paused(paused_);
    }

    /// @notice Withdraw accumulated creation fees. Only callable by factory owner.
    function withdrawFees(address payable to) external onlyOwner {
        uint256 bal = address(this).balance;
        (bool ok, ) = to.call{value: bal}("");
        if (!ok) revert WithdrawFailed();
    }

    /// @notice Accept ETH refunds from router
    receive() external payable {}
}
