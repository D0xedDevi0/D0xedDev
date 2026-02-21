// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title HandoffAnchor
 * @notice Stores cryptographic hashes of multi-agent task handoff chains
 *         Creates immutable audit trail on Base L2
 * @dev Owner can anchor new chain hashes; anyone can verify
 */
contract HandoffAnchor {
    address public owner;

    struct Anchor {
        bytes32 chainHash;
        uint256 taskCount;
        uint256 timestamp;
        string ipfsHash; // Optional: full chain stored on IPFS
    }

    Anchor[] public anchors;
    mapping(bytes32 => bool) private _anchoredHashes;

    event ChainAnchored(
        uint256 indexed anchorIndex,
        bytes32 chainHash,
        uint256 taskCount,
        uint256 timestamp
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /**
     * Anchor a handoff chain hash
     * @param chainHash Merkle root of handoff chain
     * @param taskCount Total tasks at anchor time
     * @param ipfsHash Optional IPFS hash of full chain
     */
    function anchorChain(
        bytes32 chainHash,
        uint256 taskCount,
        string memory ipfsHash
    ) external onlyOwner {
        require(chainHash != bytes32(0), "Invalid hash");

        Anchor memory anchor = Anchor({
            chainHash: chainHash,
            taskCount: taskCount,
            timestamp: block.timestamp,
            ipfsHash: ipfsHash
        });

        anchors.push(anchor);
        _anchoredHashes[chainHash] = true;

        emit ChainAnchored(anchors.length - 1, chainHash, taskCount, block.timestamp);
    }

    /**
     * Get total anchors
     */
    function anchorCount() external view returns (uint256) {
        return anchors.length;
    }

    /**
     * Get latest anchor
     */
    function getLatestAnchor() external view returns (Anchor memory) {
        require(anchors.length > 0, "No anchors yet");
        return anchors[anchors.length - 1];
    }

    /**
     * Get anchor by index
     */
    function getAnchor(uint256 index) external view returns (Anchor memory) {
        require(index < anchors.length, "Index out of bounds");
        return anchors[index];
    }

    /**
     * Verify a hash exists in anchors (O(1) lookup)
     */
    function verifyHash(bytes32 chainHash) external view returns (bool) {
        return _anchoredHashes[chainHash];
    }

    /**
     * Transfer ownership
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid address");
        owner = newOwner;
    }
}
