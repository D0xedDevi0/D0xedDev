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

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title BaseLINEBadge
 * @author baseLINE (baseline.click)
 * @notice Community badge NFTs for the baseLINE Twitch platform on Base L2.
 *         Streamers deploy collections; viewers earn/mint badges for achievements.
 * @dev Gas optimizations for Base L2:
 *      - Custom errors instead of require strings (~200 gas/revert, smaller bytecode)
 *      - unchecked increments in bounded loops
 *      - Batch mint bounded to 100 to prevent gas limit issues
 *      - ERC721Enumerable kept for on-chain queries; on Base the ~50K extra gas
 *        per mint costs < $0.001 at typical L2 gas prices
 */
contract BaseLINEBadge is ERC721, ERC721URIStorage, ERC721Enumerable, Ownable, ReentrancyGuard {
    // ── Custom Errors (gas-efficient vs require strings) ─────────────────
    error NotAuthorizedMinter();
    error MintingDisabled();
    error MaxSupplyReached();
    error InsufficientPayment();
    error LengthMismatch();
    error ExceedsMaxSupply();
    error BatchTooLarge();
    error WithdrawFailed();
    error ZeroAddress();

    // ── State ────────────────────────────────────────────────────────────
    uint256 private _nextTokenId;
    uint256 public maxSupply;
    uint256 public mintPrice;
    bool public mintingEnabled;
    string public collectionURI;

    /// @notice Maximum batch mint size to prevent gas limit issues
    uint256 public constant MAX_BATCH_SIZE = 100;

    /// @notice Minter allow-list (platform backend addresses)
    mapping(address => bool) public authorizedMinters;

    // ── Events ───────────────────────────────────────────────────────────
    event BadgeMinted(address indexed to, uint256 indexed tokenId, string uri);
    event BatchMinted(address indexed minter, uint256 count, uint256 startId);
    event MintingToggled(bool enabled);
    event MinterUpdated(address indexed minter, bool authorized);
    event CollectionURIUpdated(string uri);
    event MintPriceUpdated(uint256 oldPrice, uint256 newPrice);

    // ── Modifiers ────────────────────────────────────────────────────────
    modifier onlyMinter() {
        if (!authorizedMinters[msg.sender] && msg.sender != owner()) revert NotAuthorizedMinter();
        _;
    }

    // ── Constructor ──────────────────────────────────────────────────────
    /// @param name_ Token collection name
    /// @param symbol_ Token symbol
    /// @param maxSupply_ Maximum token supply (0 = unlimited)
    /// @param mintPrice_ Price per mint in wei (0 = free)
    /// @param collectionURI_ Collection-level metadata URI
    constructor(
        string memory name_,
        string memory symbol_,
        uint256 maxSupply_,
        uint256 mintPrice_,
        string memory collectionURI_
    ) ERC721(name_, symbol_) Ownable(msg.sender) {
        maxSupply = maxSupply_ == 0 ? type(uint256).max : maxSupply_;
        mintPrice = mintPrice_;
        collectionURI = collectionURI_;
        mintingEnabled = true;
        authorizedMinters[msg.sender] = true;
    }

    // ── Minting ──────────────────────────────────────────────────────────

    /// @notice Mint a badge to `to` with metadata at `uri`.
    /// @param to Recipient address
    /// @param uri Token metadata URI (IPFS or HTTPS)
    /// @return tokenId The minted token ID
    function mintBadge(address to, string calldata uri) external payable onlyMinter nonReentrant returns (uint256) {
        if (!mintingEnabled) revert MintingDisabled();
        if (_nextTokenId >= maxSupply) revert MaxSupplyReached();
        if (mintPrice > 0 && msg.sender != owner()) {
            if (msg.value < mintPrice) revert InsufficientPayment();
        }

        uint256 tokenId = _nextTokenId;
        unchecked { ++_nextTokenId; }
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);

        emit BadgeMinted(to, tokenId, uri);
        return tokenId;
    }

    /// @notice Batch mint badges. Owner/minter only, no payment required.
    /// @dev Bounded to MAX_BATCH_SIZE to prevent gas limit issues.
    /// @param recipients Array of recipient addresses
    /// @param uris Array of metadata URIs (must match recipients length)
    function batchMint(address[] calldata recipients, string[] calldata uris) external onlyMinter nonReentrant {
        if (!mintingEnabled) revert MintingDisabled();
        uint256 len = recipients.length;
        if (len != uris.length) revert LengthMismatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge();
        if (_nextTokenId + len > maxSupply) revert ExceedsMaxSupply();

        uint256 startId = _nextTokenId;
        for (uint256 i = 0; i < len;) {
            uint256 tokenId = _nextTokenId;
            unchecked { ++_nextTokenId; }
            _safeMint(recipients[i], tokenId);
            _setTokenURI(tokenId, uris[i]);
            emit BadgeMinted(recipients[i], tokenId, uris[i]);
            unchecked { ++i; }
        }
        emit BatchMinted(msg.sender, len, startId);
    }

    // ── Admin ────────────────────────────────────────────────────────────

    /// @notice Toggle minting on/off
    function setMintingEnabled(bool enabled) external onlyOwner {
        mintingEnabled = enabled;
        emit MintingToggled(enabled);
    }

    /// @notice Update mint price
    function setMintPrice(uint256 price) external onlyOwner {
        emit MintPriceUpdated(mintPrice, price);
        mintPrice = price;
    }

    /// @notice Add or remove an authorized minter
    function setAuthorizedMinter(address minter, bool authorized) external onlyOwner {
        if (minter == address(0)) revert ZeroAddress();
        authorizedMinters[minter] = authorized;
        emit MinterUpdated(minter, authorized);
    }

    /// @notice Update collection-level metadata URI
    function setCollectionURI(string calldata uri) external onlyOwner {
        collectionURI = uri;
        emit CollectionURIUpdated(uri);
    }

    /// @notice Withdraw accumulated mint fees to owner
    function withdraw() external onlyOwner nonReentrant {
        uint256 bal = address(this).balance;
        (bool ok, ) = payable(owner()).call{value: bal}("");
        if (!ok) revert WithdrawFailed();
    }

    // ── Views ────────────────────────────────────────────────────────────

    /// @notice Total tokens minted so far
    function totalMinted() external view returns (uint256) {
        return _nextTokenId;
    }

    /// @notice Get all token IDs owned by an address
    /// @dev For large collections, prefer off-chain indexing (Alchemy NFT API).
    function tokensByOwner(address owner_) external view returns (uint256[] memory) {
        uint256 bal = balanceOf(owner_);
        uint256[] memory tokens = new uint256[](bal);
        for (uint256 i = 0; i < bal;) {
            tokens[i] = tokenOfOwnerByIndex(owner_, i);
            unchecked { ++i; }
        }
        return tokens;
    }

    // ── Required Overrides ───────────────────────────────────────────────

    function tokenURI(uint256 tokenId) public view override(ERC721, ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC721URIStorage, ERC721Enumerable) returns (bool) {
        return super.supportsInterface(interfaceId);
    }

    function _update(address to, uint256 tokenId, address auth) internal override(ERC721, ERC721Enumerable) returns (address) {
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 value) internal override(ERC721, ERC721Enumerable) {
        super._increaseBalance(account, value);
    }
}