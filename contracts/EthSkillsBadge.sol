// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title EthSkillsBadge
 * @notice ERC-721 NFT badge contract for D0xedDev quest completions on Base L2.
 *         Each badge records which quest was completed, when, and by whom.
 *         A given wallet can only earn each quest badge once.
 */
contract EthSkillsBadge is ERC721, Ownable {
    uint256 private _nextTokenId;

    struct Badge {
        string questId;
        string questTitle;
        uint256 completedAt;
        address earner;
    }

    /// @notice Mapping from tokenId to Badge metadata
    mapping(uint256 => Badge) public badges;

    /// @notice Tracks whether an address has completed a specific quest
    mapping(address => mapping(string => bool)) public hasCompletedQuest;

    /// @notice Emitted when a quest badge is minted
    event QuestCompleted(address indexed earner, string questId, uint256 tokenId);

    constructor() ERC721("EthSkills Badge", "ESKILL") Ownable(msg.sender) {}

    /**
     * @notice Mint a quest completion badge to an earner.
     * @dev Only callable by the contract owner (the D0xedDev hub backend).
     *      Reverts if the earner already holds this quest's badge.
     * @param to         The address receiving the badge.
     * @param questId    The unique quest ID string (e.g. "first-agent-base").
     * @param questTitle Human-readable quest title for the badge metadata.
     */
    function mintBadge(
        address to,
        string calldata questId,
        string calldata questTitle
    ) external onlyOwner {
        require(!hasCompletedQuest[to][questId], "EthSkillsBadge: already completed");

        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);

        badges[tokenId] = Badge({
            questId: questId,
            questTitle: questTitle,
            completedAt: block.timestamp,
            earner: to
        });

        hasCompletedQuest[to][questId] = true;

        emit QuestCompleted(to, questId, tokenId);
    }

    /**
     * @notice Returns the full Badge metadata for a given token.
     * @param tokenId The ERC-721 token ID.
     */
    function getBadge(uint256 tokenId) external view returns (Badge memory) {
        return badges[tokenId];
    }

    /**
     * @notice Returns the total number of badges minted.
     */
    function totalMinted() external view returns (uint256) {
        return _nextTokenId;
    }
}
