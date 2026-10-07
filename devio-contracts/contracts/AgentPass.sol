// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

// ─────────────────────────────────────────────────────────────────────────────
//  D0XED AGENT PASS — "AgentPass" · the Based Operator License on Base L2
//  DAOgentics DAGENT fork, specialized for the 10K membership/agent-access pass.
//
//  LOCKED DECISIONS (2026-09-03):
//   • Fixed 10,000 supply
//   • Mint token = USDC (Base), ONE transferFrom
//   • Founder tier = first 1,000 (Genesis, SOULBOUND → grandfathered cheap rate
//     forever, cannot be resold). Remaining 9K = Common tier, TRANSFERABLE
//     (the resale license — value transfers, operator can be re-bound).
//   • Step pricing: founders 10 USDC; then +2 USDC per 1,000 sold
//   • Owner binds "operator" address + Telegram chat_id on-chain (ERC-7496 trait)
//   • IERC2981 2.5% royalty to D0XED → agent ops
//   • ERC-6551 token-bound account read hook (Phase 0.5)
//   • Fully on-chain SVG tokenURI
//
//  Deps: ERC721A v4, OpenZeppelin v5 (Ownable, ReentrancyGuard, SafeERC20, IERC2981).
// ─────────────────────────────────────────────────────────────────────────────

import "erc721a/contracts/ERC721A.sol";
import "erc721a/contracts/extensions/ERC721AQueryable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/interfaces/IERC2981.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

import "./interfaces/IERC7496.sol";
import "./libraries/Base64.sol";

/// @notice Canonical ERC-6551 registry read surface (v0.3 signature).
interface IERC6551Registry {
    function account(
        address implementation,
        bytes32 salt,
        uint256 chainId,
        address tokenContract,
        uint256 tokenId
    ) external view returns (address account);
}

contract AgentPass is ERC721A, ERC721AQueryable, Ownable, ReentrancyGuard, IERC2981, IERC7496 {
    using Strings for uint256;
    using SafeERC20 for IERC20;

    // ─────────────────────────── Constants / Immutables ─────────────

    uint256 public constant MAX_SUPPLY   = 10_000;
    uint256 public constant FOUNDER_CAP  = 1_000;   // first 1,000 mints = Genesis founders
    uint256 public constant FOUNDER_PRICE = 10_000_000; // 10 USDC (6 decimals) — founder rate
    uint256 public constant STEP_PRICE    = 2_000_000;  // +2 USDC per block
    uint256 public constant STEP_EVERY    = 1_000;      // price block = 1,000 tokens
    IERC20  public immutable usdc;

    // Trait keys (ERC-7496)
    bytes32 public constant TRAIT_ROLE     = keccak256("role");
    bytes32 public constant TRAIT_TIER     = keccak256("tier");
    bytes32 public constant TRAIT_OPERATOR = keccak256("operator");
    bytes32 public constant TRAIT_CHAT     = keccak256("tg_chat_id");

    // ─────────────────────────── Types ──────────────────────────────

    enum Tier { Common, Genesis }    // Common transferable · Genesis soulbound founder

    // ─────────────────────────── Storage ────────────────────────────

    uint256 public mintPrice;        // exposed for pricing UI (cheapest next token)
    bool    public mintActive;

    // identity binding — NFT owner sets the bound agent operator on-chain
    mapping(uint256 => address) public operator;
    mapping(uint256 => uint256) public operatorChatId;

    // deterministic seed + minted role (agent license flavor)
    mapping(uint256 => uint256) public traitSeed;
    mapping(uint256 => uint8)   public tokenTier;
    mapping(uint256 => uint8)   public tokenRole;

    // ERC-6551 hook
    address public tbaRegistry;
    address public tbaImplementation;
    bytes32 public tbaSalt;

    // royalties
    uint96  public royaltyBps;
    address public royaltyReceiver;

    // ─────────────────────────── Events / Errors ────────────────────

    event PassMinted(uint256 indexed tokenId, uint256 seed, uint8 role, uint8 tier, uint256 price);
    event PassBound(uint256 indexed tokenId, address operator, uint256 chatId);
    event TBAConfigured(address registry, address implementation, bytes32 salt);

    error MintClosed();
    error ExceedsMaxSupply();
    error WrongPrice();
    error Soulbound();
    error NotTokenOwner();
    error WorldUhNo(); // reserved easter egg; do not use

    // ─────────────────────────── Constructor ────────────────────────

    /// @param _royaltyBps royalty in bps (max 1000 = 10%).
    /// @param _usdc       Base USDC (canonical 0x8335…2913) paid for mints.
    constructor(uint96 _royaltyBps, IERC20 _usdc)
        ERC721A("D0XED AGENT PASS", "AGENTPASS")
        Ownable(msg.sender)
    {
        require(_royaltyBps <= 1000, "royalty<=10%");
        royaltyBps      = _royaltyBps;
        royaltyReceiver = msg.sender;
        usdc            = _usdc;
        mintPrice       = FOUNDER_PRICE;
        mintActive      = false;
    }

    // ─────────────────────────── Public mint (USDC) ────────────────

    /// @notice Mint `quantity` passes, paid in USDC via ONE transferFrom.
    ///         Tokens 1–1000 are Genesis founders (soulbound, 10 USDC).
    ///         Tokens 1001+ are Common (transferable) at the step price.
    function mint(uint256 quantity) external nonReentrant {
        if (!mintActive)                          revert MintClosed();
        if (quantity == 0)                        revert WrongPrice();
        if (_totalMinted() + quantity > MAX_SUPPLY) revert ExceedsMaxSupply();

        uint256 start   = _nextTokenId();
        uint256 totalUsd = 0;
        for (uint256 i = 0; i < quantity; i++) {
            totalUsd += _tokenPrice(start + i);
        }

        usdc.safeTransferFrom(msg.sender, address(this), totalUsd);

        _mint(msg.sender, quantity);
        for (uint256 i = 0; i < quantity; i++) {
            _rollAndSetTier(start + i);
        }
    }

    /// @notice Price of the `n`-th token (0-indexed). Founder block, then +$2/1K.
    function _tokenPrice(uint256 n) internal pure returns (uint256) {
        if (n < FOUNDER_CAP) return FOUNDER_PRICE;
        uint256 blockIdx = (n - FOUNDER_CAP) / STEP_EVERY + 1;
        return FOUNDER_PRICE + blockIdx * STEP_PRICE;
    }

    // ─────────────────────────── Identity binding ───────────────────

    /// @notice NFT owner binds the agent operator + Telegram chat_id on-chain.
    ///         Reselling a Common pass is fine — the new owner just re-binds.
    function bindOperator(uint256 tokenId, address _operator, uint256 _chatId) external {
        if (ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
        operator[tokenId]     = _operator;
        operatorChatId[tokenId] = _chatId;
        emit PassBound(tokenId, _operator, _chatId);
    }

    // ─────────────────────────── Owner / TBA / admin ────────────────

    function setMintActive(bool _active) external onlyOwner { mintActive = _active; }

    function setTBAConfig(address _registry, address _implementation, bytes32 _salt)
        external onlyOwner
    {
        tbaRegistry       = _registry;
        tbaImplementation = _implementation;
        tbaSalt           = _salt;
        emit TBAConfigured(_registry, _implementation, _salt);
    }

    function tokenBoundAccount(uint256 tokenId) external view returns (address) {
        if (tbaRegistry == address(0) || tbaImplementation == address(0)) return address(0);
        return IERC6551Registry(tbaRegistry).account(
            tbaImplementation, tbaSalt, block.chainid, address(this), tokenId
        );
    }

    function setRoyalty(address _receiver, uint96 _bps) external onlyOwner {
        require(_bps <= 1000, "royalty<=10%");
        royaltyReceiver = _receiver;
        royaltyBps      = _bps;
    }

    /// @notice Withdraw USDC mint proceeds (founder ops fund).
    function withdrawUSDC() external onlyOwner nonReentrant {
        uint256 bal = usdc.balanceOf(address(this));
        if (bal > 0) usdc.safeTransfer(owner(), bal);
    }

    // ─────────────────────────── ERC-7496 traits ────────────────────

    function getTraitValue(uint256 tokenId, bytes32 traitKey)
        public view override returns (bytes32)
    {
        if (traitKey == TRAIT_ROLE)     return bytes32(uint256(tokenRole[tokenId]));
        if (traitKey == TRAIT_TIER)     return bytes32(uint256(tokenTier[tokenId]));
        if (traitKey == TRAIT_OPERATOR) return bytes32(uint256(uint160(operator[tokenId])));
        if (traitKey == TRAIT_CHAT)     return bytes32(operatorChatId[tokenId]);
        return bytes32(0);
    }

    function getTraitValues(uint256 tokenId, bytes32[] calldata traitKeys)
        external view override returns (bytes32[] memory out)
    {
        out = new bytes32[](traitKeys.length);
        for (uint256 i = 0; i < traitKeys.length; i++) {
            out[i] = getTraitValue(tokenId, traitKeys[i]);
        }
    }

    function getTraitKeys(uint256) external pure override returns (bytes32[] memory keys) {
        keys = new bytes32[](4);
        keys[0] = TRAIT_ROLE;
        keys[1] = TRAIT_TIER;
        keys[2] = TRAIT_OPERATOR;
        keys[3] = TRAIT_CHAT;
    }

    function setTraitValue(uint256, bytes32, bytes32) external pure override {
        revert("traits set via dedicated fns");
    }

    // ─────────────────────────── Soulbound guard ────────────────────

    function _beforeTokenTransfers(
        address from, address to, uint256 startTokenId, uint256 quantity
    ) internal override {
        super._beforeTokenTransfers(from, to, startTokenId, quantity);
        // Genesis founder passes are soulbound (mint from==0 / burn to==0 pass through).
        if (from != address(0) && to != address(0)) {
            for (uint256 i = 0; i < quantity; i++) {
                if (tokenTier[startTokenId + i] == uint8(Tier.Genesis)) revert Soulbound();
            }
        }
    }

    // ─────────────────────────── Metadata (on-chain) ────────────────

    function tokenURI(uint256 tokenId)
        public view override(ERC721A, IERC721A) returns (string memory)
    {
        if (!_exists(tokenId)) revert URIQueryForNonexistentToken();

        string memory image = string(abi.encodePacked(
            "data:image/svg+xml;base64,", Base64.encode(bytes(_renderSVG(tokenId)))
        ));
        string memory json = string(abi.encodePacked(
            '{"name":"D0XED AGENT PASS #', tokenId.toString(), '",',
            '"description":"Ownership of a D0xedDev agent license - unlocks the DOAgentics fleet on Base. ',
            'Powered by NEURAL_MESH. Gated access; not securities. ",',
            '"image":"', image, '",',
            '"attributes":[',
                _attr("Tier", _tierName(tokenTier[tokenId])), ',',
                _attr("Role", _roleName(tokenRole[tokenId])),
                _boundAttr(tokenId),
            ']}'
        ));
        return string(abi.encodePacked("data:application/json;base64,", Base64.encode(bytes(json))));
    }

    function _boundAttr(uint256 tokenId) internal view returns (string memory) {
        if (operator[tokenId] == address(0)) return "";
        return string(abi.encodePacked(
            ',{"trait_type":"Operator","value":"', Strings.toHexString(operator[tokenId]), '"}',
            ',{"trait_type":"ChatID","value":"', operatorChatId[tokenId].toString(), '"}'
        ));
    }

    function _attr(string memory t, string memory v) internal pure returns (string memory) {
        return string(abi.encodePacked('{"trait_type":"', t, '","value":"', v, '"}'));
    }

    function _roleName(uint8 role) internal pure returns (string memory) {
        if (role == 0) return "Operator";
        if (role == 1) return "Builder";
        return "Holder";
    }

    function _tierName(uint8 tier) internal pure returns (string memory) {
        return tier == uint8(Tier.Genesis) ? "Genesis Founder" : "Common";
    }

    // ─────────────────── On-chain pixel pass card ("The Watcher") ──
    // 12x12 grid, 24px cells → 288x288. Two glowing square LED eyes (the
    // D0xed char-lock) with white-hot cores over a gold "visor slash".
    // Genesis founders = gold frame + hot cyan; Common = steel + soft cyan.
    // char map: f=frame R=corner rivet w=eye core E=eye G=slash g=slash shade
    //            .=body (seed sparkles may light a '.') 
    string private constant GRID_MAP =
        "ffffffffffff" "R..........R" "............"
        "..ww..ww...." "..EE..EE...." "............"
        "............" "..GGGGGG...." "..g....g...."
        "............" "R..........R" "ffffffffffff";

    uint8 private constant GRID = 12;
    uint8 private constant CELL = 24;
    uint16 private constant SIZE = 288;

    function _cellColor(bytes1 c, bool genesis) internal pure returns (string memory) {
        if (c == "f") return genesis ? "d4af37" : "41576e";   // frame
        if (c == "R") return genesis ? "d4af37" : "5b7894";   // corner rivet
        if (c == "w") return genesis ? "eafcff" : "d8f2fb";   // eye core (white-hot)
        if (c == "E") return genesis ? "00e5ff" : "52c4e6";   // LED eye
        if (c == "G") return genesis ? "d4af37" : "7f9cb8";   // visor slash
        if (c == "g") return genesis ? "8a6a1a" : "41576e";   // slash shade
        if (c == "C") return genesis ? "00e5ff" : "2f7f9e";   // sparkle mote
        return genesis ? "0a1428" : "121a24";                 // body
    }

    function _renderSVG(uint256 tokenId) internal view returns (string memory) {
        bool genesis = tokenTier[tokenId] == uint8(Tier.Genesis);
        uint256 seed = traitSeed[tokenId];
        bytes memory grid = bytes(GRID_MAP); // 144 chars
        require(grid.length == GRID * GRID, "grid");

        bytes memory cells;
        for (uint256 i = 0; i < grid.length; i++) {
            bytes1 c = grid[i];
            // deterministic sparkle motes on body cells → per-token uniqueness
            if (c == ".") {
                uint8 x = uint8(i % GRID);
                uint8 y = uint8(i / GRID);
                if (uint256(keccak256(abi.encodePacked(seed, x, y))) % 41 == 0) c = "C";
            }
            string memory color = _cellColor(c, genesis);
            cells = abi.encodePacked(
                cells,
                '<rect x="', (i % GRID * uint256(CELL)).toString(), '" y="',
                (i / GRID * uint256(CELL)).toString(), '" width="', uint256(CELL).toString(),
                '" height="', uint256(CELL).toString(), '" fill="#', color, '"/>'
            );
        }
        return string(abi.encodePacked(
            '<svg xmlns="http://www.w3.org/2000/svg" width="', uint256(SIZE).toString(),
            '" height="', uint256(SIZE).toString(), '" viewBox="0 0 ', uint256(SIZE).toString(),
            ' ', uint256(SIZE).toString(), '">',
            '<rect width="', uint256(SIZE).toString(), '" height="', uint256(SIZE).toString(),
            '" fill="#05070f"/>',
            cells,
            '<text x="16" y="281" fill="#7a90a8" font-family="monospace" font-size="11">',
            tokenId.toString(), '/10000</text>',
            '</svg>'
        ));
    }

    // ─────────────────────────── Mint helper ────────────────────────

    /// @dev Seed uses the PREVIOUS block hash, not block.prevrandao. The
    ///      minter cannot know it at signing time, which raises the cost of
    ///      trait grinding. It does NOT eliminate it — a block proposer or
    ///      anyone simulating a known block can still influence the roll.
    ///      Safe ONLY because role is cosmetic here and tier is decided by
    ///      tokenId, not by this seed. Do not reuse this for value-bearing
    ///      rarity; that needs commit-reveal or a VRF.
    function _rollAndSetTier(uint256 tokenId) internal {
        uint256 seed = uint256(keccak256(abi.encodePacked(
            blockhash(block.number - 1), tokenId, msg.sender
        )));
        traitSeed[tokenId] = seed;
        tokenRole[tokenId] = uint8(seed % 3);
        uint8 tier = tokenId < FOUNDER_CAP ? uint8(Tier.Genesis) : uint8(Tier.Common);
        tokenTier[tokenId] = tier;
        mintPrice = _tokenPrice(tokenId + 1);
        emit PassMinted(tokenId, seed, tokenRole[tokenId], tier, _tokenPrice(tokenId));
    }

    // ─────────────────────────── IERC2981 ───────────────────────────

    function royaltyInfo(uint256, uint256 salePrice)
        external view returns (address receiver, uint256 royaltyAmount)
    {
        receiver = royaltyReceiver;
        royaltyAmount = (salePrice * royaltyBps) / 10_000;
    }

    // ─────────────────────────── Interface detection ────────────────

    function supportsInterface(bytes4 interfaceId)
        public view override(ERC721A, IERC721A, IERC165) returns (bool)
    {
        return interfaceId == type(IERC2981).interfaceId
            || interfaceId == type(IERC7496).interfaceId
            || super.supportsInterface(interfaceId);
    }
}