// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title HandoffAnchor
 * @author D0xedDev (d0xeddev.xyz)
 * @notice On-chain coordination layer for multi-agent task management.
 *         Records task lifecycle events on Base L2 as an immutable audit trail.
 * @dev Implements Pausable for emergency stops and ReentrancyGuard for state-change safety.
 */
contract HandoffAnchor is Ownable, Pausable, ReentrancyGuard {
    // ── Enums ─────────────────────────────────────────────────────────

    /// @notice Possible states a task can be in during its lifecycle.
    enum TaskStatus { Created, Assigned, InProgress, Completed, Disputed, Cancelled }

    // ── Structs ───────────────────────────────────────────────────────

    /// @notice Full on-chain record for a single agent task.
    struct Task {
        bytes32 taskHash;       // Unique hash identifying this task.
        address creator;        // Address that created (anchored) the task.
        address assignee;       // Agent assigned to complete the task.
        TaskStatus status;      // Current lifecycle status.
        uint256 bountyUsdc;     // Off-chain USDC bounty amount (informational, in 6-decimal units).
        uint256 createdAt;      // Block timestamp when the task was anchored.
        uint256 completedAt;    // Block timestamp when the task reached a terminal state (0 if not yet).
        string metadataUri;     // IPFS URI or URL pointing to full task details.
    }

    // ── State ─────────────────────────────────────────────────────────

    /// @notice Maps taskHash to Task record.
    mapping(bytes32 => Task) public tasks;

    /// @notice Maps agent address to array of task hashes assigned to them.
    mapping(address => bytes32[]) public agentTasks;

    /// @notice Total number of tasks ever anchored.
    uint256 public totalTasks;

    /// @notice Total number of tasks that reached Completed status.
    uint256 public totalCompleted;

    /// @notice Total number of tasks that were disputed.
    uint256 public totalDisputed;

    // ── Events ────────────────────────────────────────────────────────

    /// @notice Emitted when a new task is anchored on-chain.
    event TaskCreated(bytes32 indexed taskHash, address indexed creator, address indexed assignee, uint256 bounty);

    /// @notice Emitted when the assignee marks a task as in-progress.
    event TaskStarted(bytes32 indexed taskHash, address indexed assignee);

    /// @notice Emitted when the assignee submits proof of completion.
    event TaskCompleted(bytes32 indexed taskHash, address indexed assignee, bytes proof);

    /// @notice Emitted when any party opens a dispute on a task.
    event TaskDisputed(bytes32 indexed taskHash, address indexed disputor, string reason);

    /// @notice Emitted when a task is cancelled by its creator or the owner.
    event TaskCancelled(bytes32 indexed taskHash, address indexed canceller);

    // ── Custom Errors ─────────────────────────────────────────────────

    error InvalidTaskHash();
    error TaskAlreadyExists();
    error TaskNotFound();
    error InvalidAssignee();
    error NotCreator();
    error NotAssignee();
    error InvalidStatusTransition(TaskStatus current, TaskStatus attempted);

    // ── Constructor ───────────────────────────────────────────────────

    /// @param initialOwner Address that will own the contract (can pause and manage).
    constructor(address initialOwner) Ownable(initialOwner) {}

    // ── Mutative Functions ────────────────────────────────────────────

    /**
     * @notice Anchor a new task on-chain.
     * @dev Only callable when not paused. taskHash must be unique.
     * @param taskHash      Unique identifier for this task (e.g. keccak256 of task details).
     * @param assignee      Agent address responsible for completing the task.
     * @param bountyUsdc    Informational USDC bounty in 6-decimal units (not held by contract).
     * @param metadataUri   IPFS URI or URL with full task specification.
     */
    function anchorTask(
        bytes32 taskHash,
        address assignee,
        uint256 bountyUsdc,
        string calldata metadataUri
    ) external whenNotPaused nonReentrant {
        if (taskHash == bytes32(0)) revert InvalidTaskHash();
        if (assignee == address(0)) revert InvalidAssignee();
        if (tasks[taskHash].createdAt != 0) revert TaskAlreadyExists();

        tasks[taskHash] = Task({
            taskHash: taskHash,
            creator: msg.sender,
            assignee: assignee,
            status: TaskStatus.Assigned,
            bountyUsdc: bountyUsdc,
            createdAt: block.timestamp,
            completedAt: 0,
            metadataUri: metadataUri
        });

        agentTasks[assignee].push(taskHash);
        totalTasks++;

        emit TaskCreated(taskHash, msg.sender, assignee, bountyUsdc);
    }

    /**
     * @notice Mark a task as in-progress.
     * @dev Only the assigned agent can call this. Task must be in Assigned status.
     * @param taskHash  Hash of the task to start.
     */
    function startTask(bytes32 taskHash) external whenNotPaused nonReentrant {
        Task storage task = _requireTask(taskHash);
        if (msg.sender != task.assignee) revert NotAssignee();
        if (task.status != TaskStatus.Assigned) revert InvalidStatusTransition(task.status, TaskStatus.InProgress);

        task.status = TaskStatus.InProgress;
        emit TaskStarted(taskHash, msg.sender);
    }

    /**
     * @notice Submit proof of completion for a task.
     * @dev Only the assigned agent can call this. Task must be InProgress.
     * @param taskHash  Hash of the task being completed.
     * @param proof     Arbitrary bytes proving completion (e.g. IPFS CID, tx hash).
     */
    function completeTask(bytes32 taskHash, bytes calldata proof) external whenNotPaused nonReentrant {
        Task storage task = _requireTask(taskHash);
        if (msg.sender != task.assignee) revert NotAssignee();
        if (task.status != TaskStatus.InProgress) revert InvalidStatusTransition(task.status, TaskStatus.Completed);

        task.status = TaskStatus.Completed;
        task.completedAt = block.timestamp;
        totalCompleted++;

        emit TaskCompleted(taskHash, msg.sender, proof);
    }

    /**
     * @notice Open a dispute on a task.
     * @dev Anyone can raise a dispute on an active task (Assigned or InProgress).
     * @param taskHash  Hash of the task being disputed.
     * @param reason    Human-readable reason for the dispute.
     */
    function disputeTask(bytes32 taskHash, string calldata reason) external whenNotPaused nonReentrant {
        Task storage task = _requireTask(taskHash);
        if (task.status != TaskStatus.Assigned && task.status != TaskStatus.InProgress) {
            revert InvalidStatusTransition(task.status, TaskStatus.Disputed);
        }

        task.status = TaskStatus.Disputed;
        totalDisputed++;

        emit TaskDisputed(taskHash, msg.sender, reason);
    }

    /**
     * @notice Cancel a task.
     * @dev Only the task creator or the contract owner can cancel.
     *      The task must not already be Completed or Cancelled.
     * @param taskHash  Hash of the task to cancel.
     */
    function cancelTask(bytes32 taskHash) external whenNotPaused nonReentrant {
        Task storage task = _requireTask(taskHash);
        if (msg.sender != task.creator && msg.sender != owner()) revert NotCreator();
        if (task.status == TaskStatus.Completed || task.status == TaskStatus.Cancelled) {
            revert InvalidStatusTransition(task.status, TaskStatus.Cancelled);
        }

        task.status = TaskStatus.Cancelled;
        task.completedAt = block.timestamp;

        emit TaskCancelled(taskHash, msg.sender);
    }

    // ── View Functions ────────────────────────────────────────────────

    /**
     * @notice Retrieve the full task record for a given hash.
     * @param taskHash  Hash of the task to look up.
     * @return          The Task struct.
     */
    function getTask(bytes32 taskHash) external view returns (Task memory) {
        return _requireTask(taskHash);
    }

    /**
     * @notice Get all task hashes ever assigned to an agent.
     * @param agent  Address of the agent.
     * @return       Array of task hashes.
     */
    function getAgentTasks(address agent) external view returns (bytes32[] memory) {
        return agentTasks[agent];
    }

    // ── Owner Functions ───────────────────────────────────────────────

    /// @notice Pause all task operations (emergency use only).
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Resume task operations after a pause.
    function unpause() external onlyOwner {
        _unpause();
    }

    // ── Internal Helpers ──────────────────────────────────────────────

    /**
     * @dev Return a storage reference to the task or revert if it does not exist.
     */
    function _requireTask(bytes32 taskHash) internal view returns (Task storage task) {
        task = tasks[taskHash];
        if (task.createdAt == 0) revert TaskNotFound();
    }
}
