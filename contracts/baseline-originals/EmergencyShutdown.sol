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

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title EmergencyShutdown
 * @author baseLINE (baseline.click)
 * @notice Emergency kill-switch system for the baseLINE platform.
 *         Guardians can trigger a shutdown; owner can lift it and recover funds.
 * @dev Security fixes applied:
 *      - removeGuardian now properly removes from guardians[] array (was only clearing mapping)
 *      - Custom errors for gas efficiency
 *      - Zero-address checks on all address params
 */
contract EmergencyShutdown is Ownable, ReentrancyGuard {
    // ── Custom Errors ────────────────────────────────────────────────────
    error NotGuardian();
    error AlreadyShutdown();
    error NotShutdown();
    error AlreadyGuardian();
    error CannotRemoveSelf();
    error NotActiveGuardian();
    error ZeroAddress();
    error NoFunds();
    error RecoveryFailed();
    error InvalidContract();

    // ── Events ───────────────────────────────────────────────────────────
    event EmergencyTriggered(address indexed triggeredBy, uint256 timestamp);
    event EmergencyLifted(address indexed liftedBy, uint256 timestamp);
    event GuardianAdded(address indexed guardian);
    event GuardianRemoved(address indexed guardian);
    event ContractRegistered(address indexed contractAddr, string name);
    event ContractDeactivated(address indexed contractAddr);
    event FundsRecovered(address indexed from, address indexed to, uint256 amount);
    event SafeAddressUpdated(address indexed oldSafe, address indexed newSafe);

    // ── State ────────────────────────────────────────────────────────────
    bool public isShutdown;
    uint256 public shutdownTimestamp;
    mapping(address => bool) public isGuardian;
    address[] public guardians;
    address public safeAddress;

    struct RegisteredContract {
        address addr;
        string name;
        bool active;
    }
    RegisteredContract[] public registeredContracts;

    // ── Modifiers ────────────────────────────────────────────────────────
    modifier onlyGuardian() {
        if (!isGuardian[msg.sender] && msg.sender != owner()) revert NotGuardian();
        _;
    }

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(address _safeAddress) Ownable(msg.sender) {
        if (_safeAddress == address(0)) revert ZeroAddress();
        safeAddress = _safeAddress;
        isGuardian[msg.sender] = true;
        guardians.push(msg.sender);
    }

    // ── Emergency Controls ───────────────────────────────────────────────

    /// @notice Trigger emergency shutdown. Any guardian or owner can call.
    function triggerShutdown() external onlyGuardian {
        if (isShutdown) revert AlreadyShutdown();
        isShutdown = true;
        shutdownTimestamp = block.timestamp;
        emit EmergencyTriggered(msg.sender, block.timestamp);
    }

    /// @notice Lift emergency shutdown. Owner only.
    function liftShutdown() external onlyOwner {
        if (!isShutdown) revert NotShutdown();
        isShutdown = false;
        shutdownTimestamp = 0;
        emit EmergencyLifted(msg.sender, block.timestamp);
    }

    // ── Guardian Management ──────────────────────────────────────────────

    /// @notice Add a new guardian
    function addGuardian(address _guardian) external onlyOwner {
        if (_guardian == address(0)) revert ZeroAddress();
        if (isGuardian[_guardian]) revert AlreadyGuardian();
        isGuardian[_guardian] = true;
        guardians.push(_guardian);
        emit GuardianAdded(_guardian);
    }

    /// @notice Remove a guardian. Properly cleans up both mapping and array.
    /// @dev Cannot remove the owner as guardian.
    function removeGuardian(address _guardian) external onlyOwner {
        if (!isGuardian[_guardian]) revert NotActiveGuardian();
        if (_guardian == owner()) revert CannotRemoveSelf();
        isGuardian[_guardian] = false;

        // Remove from array (swap-and-pop for gas efficiency)
        uint256 len = guardians.length;
        for (uint256 i = 0; i < len;) {
            if (guardians[i] == _guardian) {
                guardians[i] = guardians[len - 1];
                guardians.pop();
                break;
            }
            unchecked { ++i; }
        }
        emit GuardianRemoved(_guardian);
    }

    // ── Contract Registry ────────────────────────────────────────────────

    /// @notice Register a contract for tracking
    function registerContract(address _addr, string calldata _name) external onlyOwner {
        if (_addr == address(0)) revert InvalidContract();
        registeredContracts.push(RegisteredContract({addr: _addr, name: _name, active: true}));
        emit ContractRegistered(_addr, _name);
    }

    /// @notice Deactivate a registered contract by index
    function deactivateContract(uint256 index) external onlyOwner {
        registeredContracts[index].active = false;
        emit ContractDeactivated(registeredContracts[index].addr);
    }

    // ── Fund Recovery ────────────────────────────────────────────────────

    /// @notice Recover all ETH to safe address. Only during shutdown.
    function recoverFunds() external onlyOwner nonReentrant {
        if (!isShutdown) revert NotShutdown();
        uint256 bal = address(this).balance;
        if (bal == 0) revert NoFunds();
        (bool ok, ) = payable(safeAddress).call{value: bal}("");
        if (!ok) revert RecoveryFailed();
        emit FundsRecovered(address(this), safeAddress, bal);
    }

    /// @notice Update the safe recovery address
    function setSafeAddress(address _safe) external onlyOwner {
        if (_safe == address(0)) revert ZeroAddress();
        emit SafeAddressUpdated(safeAddress, _safe);
        safeAddress = _safe;
    }

    // ── Views ────────────────────────────────────────────────────────────

    function isSystemActive() external view returns (bool) {
        return !isShutdown;
    }

    function getGuardians() external view returns (address[] memory) {
        return guardians;
    }

    function getRegisteredContracts() external view returns (RegisteredContract[] memory) {
        return registeredContracts;
    }

    function guardianCount() external view returns (uint256) {
        return guardians.length;
    }

    receive() external payable {}
}
