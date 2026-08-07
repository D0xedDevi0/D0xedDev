// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title DevioX402ReceiptRegistry
/// @notice Immutable on-chain receipt log for x402 payments (v2.1 attestation).
/// @dev Every settled x402 payment produces a verifiable receipt record:
///      receiptId = keccak256(abi.encode(service, paymentTx, payer, timestamp)).
///      Receipts are IMMUTABLE after settlement — no deletion, no mutation.
///      Read-only, permissionless verification for any agent.
contract DevioX402ReceiptRegistry {
    /// @dev service id (e.g. "agent-intel", "scam-score") encoded as keccak256(string)
    struct Receipt {
        bytes32 serviceId;    // keccak256(service string)
        address payer;        // wallet that paid
        address payee;        // wallet that received (DEVIO fee wallet)
        uint256 amountUsdc;   // USDC amount paid (6 decimals)
        uint256 timestamp;    // block.timestamp when recorded
        bytes32 paymentTx;    // settlement tx hash (or zero if off-chain)
        bytes32 receiptId;    // keccak256(serviceId, paymentTx, payer, timestamp)
    }

    /// @dev one entry per receiptId — immutable once written
    mapping(bytes32 => Receipt) public receipts;

    /// @dev reverse index: serviceId => receiptId[]
    mapping(bytes32 => bytes32[]) private _serviceReceipts;

    /// @dev service id => human-readable name for off-chain consumers
    mapping(bytes32 => string) public serviceNames;

    /// @dev total receipts recorded
    uint256 public receiptCount;

    event ReceiptRecorded(
        bytes32 indexed receiptId,
        bytes32 indexed serviceId,
        address indexed payer,
        address payee,
        uint256 amountUsdc,
        uint256 timestamp,
        bytes32 paymentTx
    );
    event ServiceRegistered(bytes32 indexed serviceId, string name);

    /// @dev only the deployer/owner can register services and record receipts
    address public owner;

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "DevioX402ReceiptRegistry: not owner");
        _;
    }

    /// @notice Register a service so agents can discover valid service ids.
    function registerService(string calldata name) external onlyOwner {
        bytes32 sid = keccak256(abi.encodePacked(name));
        serviceNames[sid] = name;
        emit ServiceRegistered(sid, name);
    }

    /// @notice Record an immutable receipt. Reverts if receiptId already exists.
    /// @dev receiptId is computed on-chain so callers cannot forge collisions.
    function recordReceipt(
        string calldata service,
        address payer,
        address payee,
        uint256 amountUsdc,
        bytes32 paymentTx
    ) external onlyOwner returns (bytes32 receiptId) {
        bytes32 sid = keccak256(abi.encodePacked(service));
        require(bytes(serviceNames[sid]).length > 0, "DevioX402ReceiptRegistry: unknown service");

        receiptId = keccak256(abi.encode(sid, paymentTx, payer, block.timestamp));
        require(receipts[receiptId].receiptId == bytes32(0), "DevioX402ReceiptRegistry: duplicate");

        receipts[receiptId] = Receipt({
            serviceId: sid,
            payer: payer,
            payee: payee,
            amountUsdc: amountUsdc,
            timestamp: block.timestamp,
            paymentTx: paymentTx,
            receiptId: receiptId
        });
        _serviceReceipts[sid].push(receiptId);
        receiptCount++;

        emit ReceiptRecorded(receiptId, sid, payer, payee, amountUsdc, block.timestamp, paymentTx);
        return receiptId;
    }

    /// @notice Verify a receipt exists. Agents call this: 200 (paid) or 404 (never paid).
    function verify(bytes32 receiptId) external view returns (bool) {
        return receipts[receiptId].receiptId != bytes32(0);
    }

    /// @notice Get full receipt struct (reverts if missing).
    function getReceipt(bytes32 receiptId) external view returns (Receipt memory) {
        require(receipts[receiptId].receiptId != bytes32(0), "DevioX402ReceiptRegistry: not found");
        return receipts[receiptId];
    }

    /// @notice List all receiptIds for a service (for explorers/analytics).
    function serviceReceipts(string calldata service) external view returns (bytes32[] memory) {
        return _serviceReceipts[keccak256(abi.encodePacked(service))];
    }

    /// @notice Total receipts for a service.
    function serviceReceiptCount(string calldata service) external view returns (uint256) {
        return _serviceReceipts[keccak256(abi.encodePacked(service))].length;
    }

    /// @notice Transfer ownership (future governance).
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "DevioX402ReceiptRegistry: zero addr");
        owner = newOwner;
    }
}
