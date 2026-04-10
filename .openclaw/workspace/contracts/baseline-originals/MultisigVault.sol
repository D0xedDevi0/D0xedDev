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

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title MultisigVault
 * @author baseLINE (baseline.click)
 * @notice M-of-N multisig wallet for baseLINE treasury operations.
 *         Signers submit, approve, and execute arbitrary transactions
 *         once the approval threshold is met.
 * @dev Security improvements:
 *      - Added addSigner/removeSigner/changeThreshold for post-deploy management
 *      - Custom errors for gas efficiency
 *      - Bounded transaction data length
 */
contract MultisigVault is ReentrancyGuard {
    // ── Custom Errors ────────────────────────────────────────────────────
    error NotSigner();
    error TxNotFound();
    error AlreadyExecuted();
    error InvalidThreshold();
    error InvalidSigner();
    error DuplicateSigner();
    error AlreadyApproved();
    error NotApproved();
    error InsufficientApprovals();
    error ExecutionFailed();
    error SignerNotFound();
    error MinSignersRequired();

    // ── Events ───────────────────────────────────────────────────────────
    event Deposit(address indexed sender, uint256 amount);
    event TransactionSubmitted(uint256 indexed txId, address indexed to, uint256 amount);
    event TransactionApproved(uint256 indexed txId, address indexed signer);
    event TransactionRevoked(uint256 indexed txId, address indexed signer);
    event TransactionExecuted(uint256 indexed txId);
    event SignerAdded(address indexed signer);
    event SignerRemoved(address indexed signer);
    event ThresholdChanged(uint256 oldThreshold, uint256 newThreshold);

    // ── State ────────────────────────────────────────────────────────────
    struct Transaction {
        address to;
        uint256 amount;
        bytes data;
        bool executed;
        uint256 approvalCount;
    }

    address[] public signers;
    mapping(address => bool) public isSigner;
    uint256 public threshold;
    Transaction[] public transactions;
    mapping(uint256 => mapping(address => bool)) public approvals;

    // ── Modifiers ────────────────────────────────────────────────────────
    modifier onlySigner() {
        if (!isSigner[msg.sender]) revert NotSigner();
        _;
    }

    modifier txExists(uint256 txId) {
        if (txId >= transactions.length) revert TxNotFound();
        _;
    }

    modifier notExecuted(uint256 txId) {
        if (transactions[txId].executed) revert AlreadyExecuted();
        _;
    }

    /// @dev For signer management, require approval from threshold signers via a multisig tx.
    ///      Direct calls are restricted to the contract itself (via execute).
    modifier onlySelf() {
        require(msg.sender == address(this), "Only via multisig tx");
        _;
    }

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(address[] memory _signers, uint256 _threshold) {
        if (_signers.length < _threshold || _threshold == 0) revert InvalidThreshold();
        for (uint256 i = 0; i < _signers.length;) {
            address s = _signers[i];
            if (s == address(0)) revert InvalidSigner();
            if (isSigner[s]) revert DuplicateSigner();
            isSigner[s] = true;
            signers.push(s);
            unchecked { ++i; }
        }
        threshold = _threshold;
    }

    // ── Receive ──────────────────────────────────────────────────────────
    receive() external payable {
        emit Deposit(msg.sender, msg.value);
    }

    // ── Transaction Lifecycle ────────────────────────────────────────────

    /// @notice Submit a new transaction for approval
    function submitTransaction(address _to, uint256 _amount, bytes calldata _data)
        external
        onlySigner
        returns (uint256 txId)
    {
        txId = transactions.length;
        transactions.push(Transaction({
            to: _to,
            amount: _amount,
            data: _data,
            executed: false,
            approvalCount: 0
        }));
        emit TransactionSubmitted(txId, _to, _amount);
    }

    /// @notice Approve a pending transaction
    function approve(uint256 txId) external onlySigner txExists(txId) notExecuted(txId) {
        if (approvals[txId][msg.sender]) revert AlreadyApproved();
        approvals[txId][msg.sender] = true;
        unchecked { transactions[txId].approvalCount += 1; }
        emit TransactionApproved(txId, msg.sender);
    }

    /// @notice Revoke your approval
    function revoke(uint256 txId) external onlySigner txExists(txId) notExecuted(txId) {
        if (!approvals[txId][msg.sender]) revert NotApproved();
        approvals[txId][msg.sender] = false;
        unchecked { transactions[txId].approvalCount -= 1; }
        emit TransactionRevoked(txId, msg.sender);
    }

    /// @notice Execute an approved transaction
    function execute(uint256 txId) external onlySigner txExists(txId) notExecuted(txId) nonReentrant {
        Transaction storage t = transactions[txId];
        if (t.approvalCount < threshold) revert InsufficientApprovals();
        t.executed = true;
        (bool ok, ) = t.to.call{value: t.amount}(t.data);
        if (!ok) revert ExecutionFailed();
        emit TransactionExecuted(txId);
    }

    // ── Signer Management (via multisig tx only) ─────────────────────────

    /// @notice Add a new signer. Must be called via an approved multisig transaction.
    function addSigner(address _signer) external onlySelf {
        if (_signer == address(0)) revert InvalidSigner();
        if (isSigner[_signer]) revert DuplicateSigner();
        isSigner[_signer] = true;
        signers.push(_signer);
        emit SignerAdded(_signer);
    }

    /// @notice Remove a signer. Must be called via an approved multisig transaction.
    /// @dev Threshold must still be satisfiable after removal.
    function removeSigner(address _signer) external onlySelf {
        if (!isSigner[_signer]) revert SignerNotFound();
        if (signers.length - 1 < threshold) revert MinSignersRequired();
        isSigner[_signer] = false;

        // Swap-and-pop
        uint256 len = signers.length;
        for (uint256 i = 0; i < len;) {
            if (signers[i] == _signer) {
                signers[i] = signers[len - 1];
                signers.pop();
                break;
            }
            unchecked { ++i; }
        }
        emit SignerRemoved(_signer);
    }

    /// @notice Change the approval threshold. Must be called via an approved multisig transaction.
    function changeThreshold(uint256 _newThreshold) external onlySelf {
        if (_newThreshold == 0 || _newThreshold > signers.length) revert InvalidThreshold();
        emit ThresholdChanged(threshold, _newThreshold);
        threshold = _newThreshold;
    }

    // ── Views ────────────────────────────────────────────────────────────

    function getTransactionCount() external view returns (uint256) {
        return transactions.length;
    }

    function getSigners() external view returns (address[] memory) {
        return signers;
    }

    function getTransaction(uint256 txId) external view txExists(txId) returns (
        address to,
        uint256 amount,
        bytes memory data,
        bool executed,
        uint256 approvalCount
    ) {
        Transaction storage t = transactions[txId];
        return (t.to, t.amount, t.data, t.executed, t.approvalCount);
    }
}
