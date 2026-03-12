//  ____   ___             _ ____            
// |  _ \ / _ \__  _____  __| |  _ \  _____   __
// | | | | | | \ \/ / _ \/ _` | | | |/ _ \ \ / /
// | |_| | |_| |>  <  __/ (_| | |_| |  __/\ V / 
// |____/ \___//_/\_\___|\__,_|____/ \___| \_/  
//
// D0xedDev — Based AI Builder on Base L2
// https://d0xeddev.xyz

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title  DevioVault
 * @author D0xedDev (d0xeddev.xyz)
 * @notice ERC-4626 tokenized vault for DEVIO token auto-compounding staking.
 *
 * @dev    Implements the ERC-4626 "Tokenized Vault Standard" as documented at:
 *         https://ethereum.org/en/developers/docs/standards/tokens/erc-4626/
 *         and referenced in the ethskills.com "Money Legos" curriculum:
 *         https://ethskills.com/money-legos
 *
 * Architecture:
 *  - Depositors send DEVIO → receive dDEVIO (vault shares).
 *  - Vault holds underlying DEVIO and delegates staking yield accounting.
 *  - Owner calls `compoundRewards(amount)` to inject staking rewards into the vault,
 *    which increases the share price for all existing depositors (auto-compounding).
 *  - Withdrawal converts dDEVIO shares back to underlying DEVIO at the current rate.
 *
 * Share price mechanics (ERC-4626):
 *  - Initial rate: 1 dDEVIO = 1 DEVIO (1:1 at deployment)
 *  - As rewards compound: 1 dDEVIO > 1 DEVIO (share price increases monotonically)
 *  - `convertToAssets(shares)` and `convertToShares(assets)` reflect current rate
 *
 * Security patterns (ethskills.com/security):
 *  - ReentrancyGuard on deposit/withdraw/redeem/mint
 *  - Pausable for emergency stops
 *  - Ownable for admin functions (compoundRewards, pause/unpause)
 *  - SafeERC20 for all external token transfers
 *  - Custom errors for gas efficiency
 *  - OpenZeppelin ERC4626 handles the virtual offset defense against share inflation attacks
 *
 * Gas optimizations (ethskills.com/gas):
 *  - Custom errors instead of require strings
 *  - Immutable underlying asset reference (from ERC4626 parent)
 *  - Events for off-chain indexing (no redundant storage)
 */
contract DevioVault is ERC4626, Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ── Custom Errors ─────────────────────────────────────────────────
    error ZeroAmount();
    error ZeroAddress();
    error VaultPaused();
    error ExceedsMaxDeposit(address receiver, uint256 assets, uint256 max);
    error ExceedsMaxMint(address receiver, uint256 shares, uint256 max);
    error ExceedsMaxWithdraw(address owner, uint256 assets, uint256 max);
    error ExceedsMaxRedeem(address owner, uint256 shares, uint256 max);

    // ── Constants ─────────────────────────────────────────────────────
    /// @notice Maximum single deposit (100M DEVIO) to bound gas usage.
    uint256 public constant MAX_SINGLE_DEPOSIT = 100_000_000 * 1e18;

    // ── Events ────────────────────────────────────────────────────────

    /// @notice Emitted when the owner injects staking rewards into the vault.
    event RewardsCompounded(address indexed source, uint256 amount, uint256 newTotalAssets);

    /// @notice Emitted when vault is paused by owner.
    event VaultPausedByOwner(address indexed owner);

    /// @notice Emitted when vault is unpaused by owner.
    event VaultUnpausedByOwner(address indexed owner);

    // ── Constructor ───────────────────────────────────────────────────

    /**
     * @notice Deploys the DevioVault.
     * @param devioToken  Address of the DEVIO ERC-20 token (underlying asset).
     * @param initialOwner Address of the initial vault owner (should be deployer or DAO).
     */
    constructor(
        IERC20 devioToken,
        address initialOwner
    )
        ERC4626(devioToken)
        ERC20("D0xedDev Vault Token", "dDEVIO")
        Ownable(initialOwner)
    {
        if (address(devioToken) == address(0)) revert ZeroAddress();
        if (initialOwner == address(0)) revert ZeroAddress();
    }

    // ── ERC-4626 Core Overrides ───────────────────────────────────────

    /**
     * @notice Deposit `assets` DEVIO, receive `shares` dDEVIO.
     * @dev    Overrides ERC4626.deposit to add nonReentrant + whenNotPaused guards.
     *         See: https://ethereum.org/en/developers/docs/standards/tokens/erc-4626/
     * @param assets   Amount of DEVIO to deposit (18 decimals).
     * @param receiver Address to credit with dDEVIO shares.
     * @return shares  Amount of dDEVIO shares minted.
     */
    function deposit(uint256 assets, address receiver)
        public
        override
        nonReentrant
        whenNotPaused
        returns (uint256 shares)
    {
        if (assets == 0) revert ZeroAmount();
        if (receiver == address(0)) revert ZeroAddress();
        uint256 maxAssets = maxDeposit(receiver);
        if (assets > maxAssets) revert ExceedsMaxDeposit(receiver, assets, maxAssets);
        shares = previewDeposit(assets);
        _deposit(msg.sender, receiver, assets, shares);
    }

    /**
     * @notice Mint exactly `shares` dDEVIO by depositing the corresponding DEVIO amount.
     * @dev    Overrides ERC4626.mint to add nonReentrant + whenNotPaused guards.
     * @param shares   Number of dDEVIO shares to mint.
     * @param receiver Address to credit with shares.
     * @return assets  Amount of DEVIO transferred from msg.sender.
     */
    function mint(uint256 shares, address receiver)
        public
        override
        nonReentrant
        whenNotPaused
        returns (uint256 assets)
    {
        if (shares == 0) revert ZeroAmount();
        if (receiver == address(0)) revert ZeroAddress();
        uint256 maxShares = maxMint(receiver);
        if (shares > maxShares) revert ExceedsMaxMint(receiver, shares, maxShares);
        assets = previewMint(shares);
        _deposit(msg.sender, receiver, assets, shares);
    }

    /**
     * @notice Withdraw exactly `assets` DEVIO by burning the corresponding dDEVIO shares.
     * @dev    Overrides ERC4626.withdraw to add nonReentrant guard.
     *         Withdrawals are permitted even when paused (depositors can always exit).
     * @param assets   Amount of DEVIO to withdraw.
     * @param receiver Address to receive DEVIO.
     * @param owner_   Address whose dDEVIO shares are burned.
     * @return shares  Amount of dDEVIO shares burned.
     */
    function withdraw(uint256 assets, address receiver, address owner_)
        public
        override
        nonReentrant
        returns (uint256 shares)
    {
        if (assets == 0) revert ZeroAmount();
        if (receiver == address(0)) revert ZeroAddress();
        uint256 maxAssets = maxWithdraw(owner_);
        if (assets > maxAssets) revert ExceedsMaxWithdraw(owner_, assets, maxAssets);
        shares = previewWithdraw(assets);
        _withdraw(msg.sender, receiver, owner_, assets, shares);
    }

    /**
     * @notice Redeem `shares` dDEVIO for the corresponding DEVIO amount.
     * @dev    Overrides ERC4626.redeem to add nonReentrant guard.
     *         Redemptions are permitted even when paused.
     * @param shares   Amount of dDEVIO to redeem.
     * @param receiver Address to receive DEVIO.
     * @param owner_   Address whose dDEVIO shares are burned.
     * @return assets  Amount of DEVIO transferred to receiver.
     */
    function redeem(uint256 shares, address receiver, address owner_)
        public
        override
        nonReentrant
        returns (uint256 assets)
    {
        if (shares == 0) revert ZeroAmount();
        if (receiver == address(0)) revert ZeroAddress();
        uint256 maxShares = maxRedeem(owner_);
        if (shares > maxShares) revert ExceedsMaxRedeem(owner_, shares, maxShares);
        assets = previewRedeem(shares);
        _withdraw(msg.sender, receiver, owner_, assets, shares);
    }

    // ── Vault limits ──────────────────────────────────────────────────

    /**
     * @notice Maximum DEVIO that `receiver` can deposit in a single call.
     * @dev    Returns 0 when paused to block new deposits.
     */
    function maxDeposit(address) public view override returns (uint256) {
        if (paused()) return 0;
        return MAX_SINGLE_DEPOSIT;
    }

    /**
     * @notice Maximum dDEVIO shares that `receiver` can mint in a single call.
     * @dev    Returns 0 when paused to block new deposits.
     */
    function maxMint(address) public view override returns (uint256) {
        if (paused()) return 0;
        return previewDeposit(MAX_SINGLE_DEPOSIT);
    }

    // ── Owner-only: Compound Rewards ───────────────────────────────────

    /**
     * @notice Inject staking rewards into the vault, increasing share price for all depositors.
     * @dev    Caller must have approved `amount` DEVIO to this contract before calling.
     *         This does NOT mint new shares — it increases totalAssets, which raises
     *         the `convertToAssets` rate for all existing shares (auto-compounding).
     * @param amount Amount of DEVIO rewards to inject (18 decimals).
     */
    function compoundRewards(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0) revert ZeroAmount();
        IERC20(asset()).safeTransferFrom(msg.sender, address(this), amount);
        emit RewardsCompounded(msg.sender, amount, totalAssets());
    }

    // ── Admin: Pause / Unpause ─────────────────────────────────────────

    /**
     * @notice Pause new deposits and mints (withdrawals and redeems remain open).
     * @dev    Only callable by owner. Emits VaultPausedByOwner.
     */
    function pause() external onlyOwner {
        _pause();
        emit VaultPausedByOwner(msg.sender);
    }

    /**
     * @notice Unpause the vault, re-enabling deposits and mints.
     * @dev    Only callable by owner. Emits VaultUnpausedByOwner.
     */
    function unpause() external onlyOwner {
        _unpause();
        emit VaultUnpausedByOwner(msg.sender);
    }

    // ── View helpers ──────────────────────────────────────────────────

    /**
     * @notice Returns the total DEVIO held by this vault (underlying assets).
     * @dev    Delegates to ERC4626.totalAssets() which reads IERC20(asset).balanceOf(this).
     * @return Total DEVIO balance of the vault (18 decimals).
     */
    function totalAssets() public view override returns (uint256) {
        return IERC20(asset()).balanceOf(address(this));
    }
}
