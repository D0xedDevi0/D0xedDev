// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

// ─────────────────────────────────────────────────────────────────────────────
//  D0XED PROPHET — "Genesis II" · the OBSIDIAN crisp-pixel oracle drop · Base L2
//
//  LOCKED DECISIONS (2026-09-04):
//   • Fixed 1,000 supply (990 weighted Commons across 10 designs + 10 1-of-1s)
//   • Art/rarity curation is OFF-CHAIN + deterministic (minter.py manifest):
//     token id N reveals design via manifest.json — names already stripped,
//     every 1-of-1 appears exactly once, byte-identical per-token assets.
//     Contract only mints sequential ids 1..1000 and reveals through baseURI.
//   • Free community mint (mintPrice = 0) by default; owner may set price/limits.
//   • Max 5 per wallet to keep the drop spreadable.
//   • IERC2981 5% royalty to D0XED.
//   • tokenURI = baseURI + {id}.json (Arweave/IPFS/Hosted mirror set by owner).
//
//  Deps: ERC721A v4, OpenZeppelin v5 (Ownable, ReentrancyGuard, IERC2981).
// ─────────────────────────────────────────────────────────────────────────────

import "erc721a/contracts/ERC721A.sol";
import "erc721a/contracts/extensions/ERC721AQueryable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/interfaces/IERC2981.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

contract D0xedProphet is ERC721A, ERC721AQueryable, Ownable, ReentrancyGuard, IERC2981 {
    using Strings for uint256;

    uint256 public constant MAX_SUPPLY     = 1_000;
    uint256 public constant MAX_PER_MINT   = 5;
    uint256 public constant MAX_PER_WALLET = 5;

    uint256 public mintPrice;
    bool    public mintActive;

    uint96  public royaltyBps;
    address public royaltyReceiver;

    string public baseURI;
    string public _contractURI;

    event Minted(address indexed to, uint256 quantity, uint256 startTokenId, uint256 totalCost);
    event BaseURISet(string baseURI);
    event ContractURISet(string uri);
    event RoyaltySet(address receiver, uint96 bps);
    event MintToggled(bool active);
    event MintPriceSet(uint256 price);

    error MintClosed();
    error ExceedsMaxSupply();
    error ExceedsPerMint();
    error ExceedsPerWallet();
    error WrongPrice();
    error NoBaseURI();

    /// @param _baseURI   reveal base (trailing slash) or empty until set by owner.
    /// @param _royaltyBps royalty in bps (max 1000 = 10%).
    constructor(string memory _baseURI, uint96 _royaltyBps)
        ERC721A("D0XED PROPHET", "PROPHET")
        Ownable(msg.sender)
    {
        require(_royaltyBps <= 1000, "royalty<=10%");
        baseURI         = _baseURI;
        royaltyBps      = _royaltyBps;
        royaltyReceiver = msg.sender;
        mintPrice       = 0;   // free community drop
        mintActive      = false;
    }

    // ─────────────────────────── Public mint (ETH / free) ─────────

    /// @notice Mint `quantity` Prophets. Free by default; owner can set a price.
    function mint(uint256 quantity) external payable nonReentrant {
        if (!mintActive)                       revert MintClosed();
        if (quantity == 0 || quantity > MAX_PER_MINT) revert ExceedsPerMint();
        if (_totalMinted() + quantity > MAX_SUPPLY)   revert ExceedsMaxSupply();
        if (_numberMinted(msg.sender) + quantity > MAX_PER_WALLET) revert ExceedsPerWallet();

        uint256 totalCost = mintPrice * quantity;
        if (msg.value < totalCost) revert WrongPrice();

        _mint(msg.sender, quantity);
        emit Minted(msg.sender, quantity, _nextTokenId() - quantity, totalCost);

        // refund exact overpayment
        if (msg.value > totalCost) {
            (bool ok, ) = payable(msg.sender).call{value: msg.value - totalCost}("");
            require(ok, "refund failed");
        }
    }

    // ─────────────────────────── Owner / admin ────────────────────

    function setMintActive(bool _active) external onlyOwner {
        mintActive = _active;
        emit MintToggled(_active);
    }

    function setMintPrice(uint256 _price) external onlyOwner {
        mintPrice = _price;
        emit MintPriceSet(_price);
    }

    function setBaseURI(string memory _base) external onlyOwner {
        baseURI = _base;
        emit BaseURISet(_base);
    }

    function setContractURI(string memory _uri) external onlyOwner {
        _contractURI = _uri;
        emit ContractURISet(_uri);
    }

    function setRoyalty(address _receiver, uint96 _bps) external onlyOwner {
        require(_bps <= 1000, "royalty<=10%");
        royaltyReceiver = _receiver;
        royaltyBps      = _bps;
        emit RoyaltySet(_receiver, _bps);
    }

    /// @notice Sweep native ETH mint proceeds (free mint → typically only refund dust).
    function withdraw() external onlyOwner nonReentrant {
        uint256 bal = address(this).balance;
        if (bal > 0) {
            (bool ok, ) = payable(owner()).call{value: bal}("");
            require(ok, "withdraw failed");
        }
    }

    /// @notice Airdrop exact token ids (post-reveal, non-minted 1-of-1s etc).
    function ownerAirdrop(address to, uint256 quantity) external onlyOwner nonReentrant {
        if (_totalMinted() + quantity > MAX_SUPPLY) revert ExceedsMaxSupply();
        _mint(to, quantity);
    }

    // ─────────────────────────── Metadata ─────────────────────────

    /// @notice Reveals the deterministic manifest entry: baseURI/{id}.json
    function tokenURI(uint256 tokenId)
        public view override(ERC721A, IERC721A) returns (string memory)
    {
        if (!_exists(tokenId)) revert URIQueryForNonexistentToken();
        if (bytes(baseURI).length == 0) revert NoBaseURI();
        return string(abi.encodePacked(baseURI, tokenId.toString(), ".json"));
    }

    function contractURI() external view returns (string memory) {
        return _contractURI;
    }

    // ─────────────────────────── IERC2981 ─────────────────────────

    function royaltyInfo(uint256, uint256 salePrice)
        external view returns (address receiver, uint256 royaltyAmount)
    {
        receiver = royaltyReceiver;
        royaltyAmount = (salePrice * royaltyBps) / 10_000;
    }

    // ─────────────────────────── Interface detection ──────────────

    function supportsInterface(bytes4 interfaceId)
        public view override(ERC721A, IERC721A, IERC165) returns (bool)
    {
        return interfaceId == type(IERC2981).interfaceId
            || super.supportsInterface(interfaceId);
    }
}
