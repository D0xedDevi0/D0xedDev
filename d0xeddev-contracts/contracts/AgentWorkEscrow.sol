// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title AgentWorkEscrow
/// @notice Hand your NFT to an operator (agent) to be worked on WITHOUT trusting
///         the operator. The token is held by this contract and ALWAYS returns to
///         the depositor. The fee (native ETH) only ever leaves to the worker on
///         accept, on a stale settle after the dispute window, or on a resolver ruling.
///
/// Invariants:
///  - No code path sends the token anywhere but back to `depositor`.
///  - No admin path moves escrowed ETH (owner only manages resolvers).
///  - A collection+tokenId sits in exactly ONE job at a time (lock mapping).
///  - If no delivery arrives by `deadline`, the depositor can always reclaim
///    token + fee.
contract AgentWorkEscrow is IERC721Receiver, Ownable {
    enum Status {
        None,
        Open,
        Delivered,
        Disputed,
        Settled,
        Reclaimed
    }

    struct Job {
        address depositor;
        address worker;
        address collection;
        uint96 fee;
        uint64 deadline;
        uint64 deliveredAt;
        uint256 tokenId;
        bytes32 taskHash;
        bytes32 deliveryHash;
        Status status;
        bool feeToWorker;
    }

    uint64 public constant MAX_WINDOW = 365 days;

    /// @notice Seconds after a delivery before anyone may force-settle to the worker.
    uint64 public immutable disputeWindow;

    uint256 public nextJobId = 1;

    mapping(uint256 => Job) public jobs;
    /// @notice collection => tokenId => jobId currently holding the token (0 = free)
    mapping(address => mapping(uint256 => uint256)) public activeJobOf;
    mapping(address => bool) public isResolver;

    event Deposited(
        uint256 indexed jobId,
        address indexed depositor,
        address indexed worker,
        address collection,
        uint256 tokenId,
        uint96 fee,
        uint64 deadline,
        bytes32 taskHash
    );
    event Delivered(uint256 indexed jobId, bytes32 deliveryHash);
    event Settled(uint256 indexed jobId, bool paidWorker);
    event Reclaimed(uint256 indexed jobId);
    event Disputed(uint256 indexed jobId);
    event ResolverSet(address indexed resolver, bool allowed);

    error BadArgs();
    error NotDepositor();
    error NotWorker();
    error NotResolver();
    error BadStatus();
    error PastDeadline();
    error TooEarly();
    error WindowOpen();
    error TokenLocked();
    error EthTransferFailed();

    constructor(uint64 _disputeWindow, address _owner) Ownable(_owner) {
        if (_disputeWindow == 0 || _disputeWindow > MAX_WINDOW) revert BadArgs();
        disputeWindow = _disputeWindow;
    }

    // ---------------------------------------------------------------- admin

    function setResolver(address resolver, bool allowed) external onlyOwner {
        isResolver[resolver] = allowed;
        emit ResolverSet(resolver, allowed);
    }

    // --------------------------------------------------------------- deposit

    /// @notice Deposit an NFT plus a native-ETH fee for `worker` to work on it.
    function deposit(
        address collection,
        uint256 tokenId,
        address worker,
        uint64 deadline,
        bytes32 taskHash
    ) external payable returns (uint256 jobId) {
        if (
            collection == address(0) ||
            worker == address(0) ||
            deadline <= block.timestamp ||
            deadline > block.timestamp + MAX_WINDOW
        ) revert BadArgs();
        if (activeJobOf[collection][tokenId] != 0) revert TokenLocked();

        jobId = nextJobId++;
        Job storage j = jobs[jobId];
        j.depositor = msg.sender;
        j.worker = worker;
        j.collection = collection;
        j.tokenId = tokenId;
        j.fee = uint96(msg.value);
        j.deadline = deadline;
        j.taskHash = taskHash;
        j.status = Status.Open;

        activeJobOf[collection][tokenId] = jobId;

        IERC721(collection).safeTransferFrom(msg.sender, address(this), tokenId);
        if (IERC721(collection).ownerOf(tokenId) != address(this)) revert BadArgs();

        emit Deposited(
            jobId,
            msg.sender,
            worker,
            collection,
            tokenId,
            uint96(msg.value),
            deadline,
            taskHash
        );
    }

    // ------------------------------------------------------------- delivery

    function deliver(uint256 jobId, bytes32 deliveryHash) external {
        Job storage j = jobs[jobId];
        if (msg.sender != j.worker) revert NotWorker();
        if (j.status != Status.Open || deliveryHash == bytes32(0)) revert BadStatus();
        if (block.timestamp > j.deadline) revert PastDeadline();

        j.deliveryHash = deliveryHash;
        j.deliveredAt = uint64(block.timestamp);
        j.status = Status.Delivered;

        emit Delivered(jobId, deliveryHash);
    }

    // ----------------------------------------------------------- settlement

    /// @notice Depositor accepts the delivery: token home, fee to the worker.
    function accept(uint256 jobId) external {
        Job storage j = jobs[jobId];
        if (msg.sender != j.depositor) revert NotDepositor();
        if (j.status != Status.Delivered) revert BadStatus();
        _settleWith(jobId, true);
    }

    /// @notice Depositor contests the delivery inside the dispute window.
    function dispute(uint256 jobId) external {
        Job storage j = jobs[jobId];
        if (msg.sender != j.depositor) revert NotDepositor();
        if (j.status != Status.Delivered) revert BadStatus();
        if (block.timestamp > j.deliveredAt + disputeWindow) revert WindowOpen();

        j.status = Status.Disputed;
        emit Disputed(jobId);
    }

    /// @notice Force-settle a delivery the depositor never answered.
    function settleStale(uint256 jobId) external {
        Job storage j = jobs[jobId];
        if (j.status != Status.Delivered) revert BadStatus();
        if (block.timestamp <= j.deliveredAt + disputeWindow) revert TooEarly();

        _settleWith(jobId, true);
    }

    /// @notice Resolver ruling on a contested delivery. Token always goes home;
    ///         the resolver only decides who keeps the fee.
    function resolveDispute(uint256 jobId, bool payWorker) external {
        if (!isResolver[msg.sender]) revert NotResolver();
        Job storage j = jobs[jobId];
        if (j.status != Status.Disputed) revert BadStatus();

        _settleWith(jobId, payWorker);
    }

    /// @notice No delivery before the deadline: token + fee come home.
    function reclaim(uint256 jobId) external {
        Job storage j = jobs[jobId];
        if (msg.sender != j.depositor) revert NotDepositor();
        if (j.status != Status.Open) revert BadStatus();
        if (block.timestamp <= j.deadline) revert TooEarly();

        j.status = Status.Reclaimed;
        activeJobOf[j.collection][j.tokenId] = 0;

        _returnToken(j.collection, j.tokenId, j.depositor);
        _pay(j.depositor, j.fee);

        emit Reclaimed(jobId);
    }

    // ---------------------------------------------------------------- views

    function jobOf(address collection, uint256 tokenId) external view returns (uint256) {
        return activeJobOf[collection][tokenId];
    }

    // ------------------------------------------------------------- internal

    function _settleWith(uint256 jobId, bool payWorker) internal {
        Job storage j = jobs[jobId];
        j.status = Status.Settled;
        j.feeToWorker = payWorker;

        activeJobOf[j.collection][j.tokenId] = 0;

        _returnToken(j.collection, j.tokenId, j.depositor);
        _pay(payWorker ? j.worker : j.depositor, j.fee);

        emit Settled(jobId, payWorker);
    }

    /// @dev Plain transferFrom (never safeTransferFrom) so a return can never
    ///      brick on a depositor contract that lacks IERC721Receiver.
    function _returnToken(address collection, uint256 tokenId, address to) internal {
        IERC721(collection).transferFrom(address(this), to, tokenId);
    }

    function _pay(address to, uint96 amount) internal {
        if (amount == 0) return;
        (bool ok, ) = payable(to).call{value: amount}("");
        if (!ok) revert EthTransferFailed();
    }

    function onERC721Received(
        address,
        address,
        uint256,
        bytes calldata
    ) external pure returns (bytes4) {
        return IERC721Receiver.onERC721Received.selector;
    }

    receive() external payable {}
}
