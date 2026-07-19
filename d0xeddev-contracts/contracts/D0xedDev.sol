// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import "erc721a/contracts/ERC721A.sol";
import "erc721a/contracts/extensions/ERC721AQueryable.sol";
// NOTE: OpenZeppelin v5 paths. ReentrancyGuard moved security/ -> utils/ in v5.
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/interfaces/IERC2981.sol";

/// @title  D0xedDev — "D0xed Dev" Identity Mint
/// @notice ERC721A-powered identity badges on Base L2, binding on-chain NFTs to
///         Helixa agent/human identities (Agent Aura). Built for cheap batch mints.
///
/// @dev    Design notes:
///         - ERC721A keeps mint gas ~flat across batch sizes (one packed ownership
///           write per contiguous run instead of per-token). Ideal for multi-mint drops.
///         - ERC721AQueryable adds gas-efficient `tokensOfOwner` / `tokenOfOwnerByIndex`
///           so the D0xedDev indexer doesn't need to scan Transfer logs on Base.
///         - Helixa link is done OFF-CHAIN (Express/Python backend runs SIWA verify
///           against api.helixa.xyz, then calls ownerMint + linkHelixa). The contract
///           only stores the resulting agentId — it never trusts the caller to assert it.
///         - v4.x BREAKING: ERC721A owns `supportsInterface`. Any OZ interface (here
///           IERC2981) MUST be folded in via the override below, or wallets/marketplaces
///           will silently fail to detect royalties.
contract D0xedDev is ERC721A, ERC721AQueryable, Ownable, ReentrancyGuard, IERC2981 {
    // ───────────────────────────── Constants ─────────────────────────────

    /// @dev Base mainnet chain id is 8453. Used only for documentation/clarity;
    ///      the contract itself is chain-agnostic (deploy to Base).
    uint256 public constant BASE_CHAIN_ID = 8453;

    // ───────────────────────────── Storage ───────────────────────────────

    uint256 public immutable maxSupply;
    uint256 public mintPrice;          // wei per token (set 0 for free "text-only" mint)
    uint256 public maxPerTx;           // cap mints per transaction (anti-whale)
    bool    public mintActive;

    string  private _baseTokenURI;

    /// @dev royaltyBps in basis points (e.g. 500 = 5%). Goes to the treasury.
    uint96  public royaltyBps;
    address public royaltyReceiver;

    // ── Helixa bindings ──
    /// @dev tokenId => Helixa agentId (0 = unlinked). Set by owner after SIWA verify.
    mapping(uint256 => uint256) public tokenHelixaAgentId;
    /// @dev tokenId => kind: 0 unbound, 1 agent, 2 human. Mirrors Cody's Helixa split.
    mapping(uint256 => uint8)  public tokenKind;

    // ───────────────────────────── Events ────────────────────────────────

    event HelixaLinked(uint256 indexed tokenId, uint256 indexed agentId, uint8 kind);
    event MintConfigUpdated(uint256 mintPrice, uint256 maxPerTx, bool mintActive);

    // ───────────────────────────── Errors ────────────────────────────────

    error MintClosed();
    error ExceedsMaxSupply();
    error ExceedsMaxPerTx();
    error WrongValue();
    error NotTokenOwner();

    // ───────────────────────────── Constructor ───────────────────────────

    /// @param _maxSupply   Hard cap on total tokens (e.g. 10_000).
    /// @param _mintPrice   wei per token; 0 for a free community mint.
    /// @param _maxPerTx    max tokens per public mint tx.
    /// @param _uriInit    metadata base (e.g. ipfs://<cid>/ or https://d0xeddev.com/api/token/).
    /// @param _royaltyBps  royalty in bps (max 1000 = 10%).
    constructor(
        uint256 _maxSupply,
        uint256 _mintPrice,
        uint256 _maxPerTx,
        string  memory _uriInit,
        uint96  _royaltyBps
    ) ERC721A("D0xed Dev", "D0XDEV") Ownable(msg.sender) {
        require(_maxSupply > 0, "maxSupply>0");
        require(_royaltyBps <= 1000, "royalty<=10%");
        maxSupply        = _maxSupply;
        mintPrice        = _mintPrice;
        maxPerTx         = _maxPerTx == 0 ? _maxSupply : _maxPerTx;
        _baseTokenURI    = _uriInit;
        royaltyBps       = _royaltyBps;
        royaltyReceiver  = msg.sender;
        mintActive       = false; // owner flips on when ready
    }

    // ───────────────────────────── Public mint ───────────────────────────

    /// @notice Public mint. Cost = mintPrice * quantity. Gas stays ~flat as quantity rises.
    function mint(uint256 quantity) external payable {
        if (!mintActive)            revert MintClosed();
        if (quantity == 0 || quantity > maxPerTx) revert ExceedsMaxPerTx();
        if (_totalMinted() + quantity > maxSupply) revert ExceedsMaxSupply();
        if (msg.value != mintPrice * quantity)     revert WrongValue();

        // ERC721A: second arg is quantity, not a tokenId. Sequential IDs assigned internally.
        _mint(msg.sender, quantity);
    }

    // ───────────────────────────── Owner / admin ─────────────────────────

    /// @notice Owner mint for airdrops, agent claims, and Helixa-bound issuance.
    function ownerMint(address to, uint256 quantity) external onlyOwner {
        if (_totalMinted() + quantity > maxSupply) revert ExceedsMaxSupply();
        _mint(to, quantity);
    }

    /// @notice Bind a minted token to a verified Helixa identity.
    /// @dev Caller (D0xedDev backend) must have already run SIWA verification off-chain
    ///      against api.helixa.xyz before invoking this. kind: 1=agent, 2=human.
    function linkHelixa(uint256 tokenId, uint256 agentId, uint8 kind)
        external
        onlyOwner
    {
        if (kind != 1 && kind != 2) revert("kind 1|2");
        tokenHelixaAgentId[tokenId] = agentId;
        tokenKind[tokenId]          = kind;
        emit HelixaLinked(tokenId, agentId, kind);
    }

    /// @notice Flip mint on/off and adjust pricing (all-in-one to save owner gas).
    function setMintConfig(uint256 _mintPrice, uint256 _maxPerTx, bool _mintActive)
        external
        onlyOwner
    {
        mintPrice = _mintPrice;
        maxPerTx  = _maxPerTx == 0 ? maxSupply : _maxPerTx;
        mintActive = _mintActive;
        emit MintConfigUpdated(_mintPrice, maxPerTx, _mintActive);
    }

    function setBaseURI(string calldata _uri) external onlyOwner {
        _baseTokenURI = _uri;
    }

    function setRoyalty(address _receiver, uint96 _bps) external onlyOwner {
        require(_bps <= 1000, "royalty<=10%");
        royaltyReceiver = _receiver;
        royaltyBps      = _bps;
    }

    /// @notice Pull proceeds to owner. nonReentrant since it touches value.
    function withdraw() external onlyOwner nonReentrant {
        (bool ok, ) = payable(owner()).call{value: address(this).balance}("");
        require(ok, "withdraw failed");
    }

    // ───────────────────────────── Metadata / royalties ──────────────────

    function _baseURI() internal view override returns (string memory) {
        return _baseTokenURI;
    }

    /// @dev IERC2981 royalty info. Marketplaces (OpenSea, etc.) read this.
    function royaltyInfo(uint256, uint256 salePrice)
        external
        view
        override
        returns (address receiver, uint256 royaltyAmount)
    {
        receiver = royaltyReceiver;
        royaltyAmount = (salePrice * royaltyBps) / 10_000;
    }

    // ── Interface detection (v4 gotcha handled here) ──
    /// @dev Must include ERC721A's own supportsInterface AND IERC165 from OZ chain,
    ///      then add IERC2981. Missing this silently breaks marketplace royalty detection.
    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721A, IERC721A, IERC165)
        returns (bool)
    {
        return interfaceId == type(IERC2981).interfaceId
            || super.supportsInterface(interfaceId);
    }

    // ───────────────────────────── Convenience view ──────────────────────

    /// @notice Next token id that will be minted (useful for frontend "your token #").
    function nextTokenId() external view returns (uint256) {
        return _nextTokenId();
    }
}
