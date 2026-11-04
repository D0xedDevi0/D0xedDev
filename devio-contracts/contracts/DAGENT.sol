// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

// ─────────────────────────────────────────────────────────────────────────────
//  DAOgentics — "DAGENT" · the Based Agent Genesis
//  D0xedDev exclusive NFT on Base L2. Each token is a LIVE micro-agent account:
//  on-chain pixel sprite, dynamic ERC-7496 traits, soulbound Genesis tier, and a
//  hook to an ERC-6551 token-bound account that lets the agent own assets + execute.
//
//  The "soul" is NEURAL_MESH: tokenId maps to an agent_id namespace in the mesh.
//  That wiring is off-chain (Phase 1); this contract is the on-chain key + capability
//  ledger it authenticates against.
//
//  Deps: ERC721A v4 (batch mint), OpenZeppelin v5 (Ownable, ReentrancyGuard, IERC2981).
//  NOTE OZ v5 import paths: ReentrancyGuard is utils/ (not security/).
// ─────────────────────────────────────────────────────────────────────────────

import "erc721a/contracts/ERC721A.sol";
import "erc721a/contracts/extensions/ERC721AQueryable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/interfaces/IERC2981.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

import "./interfaces/IERC7496.sol";
import "./libraries/Base64.sol";

/// @notice ERC-6551 registry read surface (canonical ERC-6551 v0.3 signature).
///         Full registry + account deploy are Phase 0.5; the contract exposes the
///         hook + a `tokenBoundAccount()` view. Canonical registry is deployed at
///         0x000000006551c19487814612e58FE06813775758 on all EVM chains (Base 8453).
///         NOTE: arg order is (implementation, salt, chainId, tokenContract, tokenId)
///         with salt as bytes32 — matches the real ERC-6551 registry, NOT the earlier
///         local prototype that had salt last.
interface IERC6551Registry {
    function account(
        address implementation,
        bytes32 salt,
        uint256 chainId,
        address tokenContract,
        uint256 tokenId
    ) external view returns (address account);
}

contract DAGENT is ERC721A, ERC721AQueryable, Ownable, ReentrancyGuard, IERC2981, IERC7496 {
    using Strings for uint256;

    // ─────────────────────────── Constants ───────────────────────────

    uint256 public constant BASE_CHAIN_ID = 8453;

    // Trait keys (ERC-7496). Values are bytes32, encoded from the typed storage below.
    bytes32 public constant TRAIT_ROLE   = keccak256("role");
    bytes32 public constant TRAIT_TIER   = keccak256("tier");
    bytes32 public constant TRAIT_LEVEL  = keccak256("level");
    bytes32 public constant TRAIT_XP     = keccak256("xp");
    bytes32 public constant TRAIT_STATE  = keccak256("state");
    bytes32 public constant TRAIT_PERKS  = keccak256("perks");
    // Piece 2 — custom persona (holder-built social agent)
    bytes32 public constant TRAIT_PERSONA_NAME  = keccak256("persona_name");
    bytes32 public constant TRAIT_PERSONA_DESC  = keccak256("persona_desc");
    bytes32 public constant TRAIT_PERSONA_VOICE = keccak256("persona_voice");
    bytes32 public constant TRAIT_AUTONOMY      = keccak256("autonomy");
    bytes32 public constant TRAIT_PERSONA_SEED  = keccak256("persona_seed");

    // ─────────────────────────── Types ──────────────────────────────

    /// @dev Tier: 0 Common, 1 Rare, 2 Legendary (public), 3 Genesis (soulbound).
    enum Tier { Common, Rare, Legendary, Genesis }

    /// @dev Role (base job class): 0 Researcher, 1 Poster, 2 Curator, 3 Observer.
    enum Role { Researcher, Poster, Curator, Observer }

    // ─────────────────────────── Storage ────────────────────────────

    uint256 public immutable maxSupply;
    uint256 public mintPrice;
    uint256 public maxPerTx;
    bool    public mintActive;

    // per-token capability ledger
    mapping(uint256 => uint256) public traitSeed;      // deterministic seed set at mint
    mapping(uint256 => uint256) public tokenXp;        // earned XP
    mapping(uint256 => bool)    public tokenAwake;     // state: awake (executing) vs dreaming
    mapping(uint256 => uint8)   public tokenRole;      // cached Role for cheap reads
    mapping(uint256 => uint8)   public tokenTier;      // cached Tier

    // Piece 2 — custom persona (holder-built). bytes32-packed for ERC-7496 reads.
    // personaName/personaDesc are UTF-8 left-aligned bytes (max 31 bytes each).
    mapping(uint256 => bytes32) public personaName;
    mapping(uint256 => bytes32) public personaDesc;
    mapping(uint256 => uint8)   public personaVoice;   // 0 default /1 witty /2 deadpan /3 fam /4 thesis
    mapping(uint256 => uint8)   public autonomy;       // 0 manual /1 semi /2 full
    mapping(uint256 => uint256) public personaSeed;    // deterministic, rolled at first config

    // ERC-6551 hook (Phase 0.5 wires registry + implementation)
    address public tbaRegistry;
    address public tbaImplementation;
    bytes32 public tbaSalt;

    // royalties (IERC2981)
    uint96  public royaltyBps;
    address public royaltyReceiver;

    // off-chain mesh runtime that may set traits (distinct from owner for safety)
    address public runtime;

    // ─────────────────────────── Events / Errors ────────────────────

    event AgentMinted(uint256 indexed tokenId, uint256 seed, uint8 role, uint8 tier);
    event TraitUpdated(uint256 indexed tokenId, bytes32 indexed traitKey, bytes32 value);
    event RuntimeUpdated(address indexed runtime);
    event TBAConfigured(address registry, address implementation, bytes32 salt);

    error MintClosed();
    error ExceedsMaxSupply();
    error ExceedsMaxPerTx();
    error WrongValue();
    error NotRuntime();
    error Soulbound();
    error InvalidTier();
    error NotTokenOwner();
    error BlankPersona();
    error AutonomyTooHigh();

    // ─────────────────────────── Modifiers ──────────────────────────

    modifier onlyRuntime() {
        if (msg.sender != runtime && msg.sender != owner()) revert NotRuntime();
        _;
    }

    // ─────────────────────────── Constructor ────────────────────────

    /// @param _maxSupply   Hard cap.
    /// @param _mintPrice   wei per token (0 = free community mint).
    /// @param _maxPerTx    max per public mint tx.
    /// @param _royaltyBps  royalty in bps (max 1000 = 10%).
    constructor(
        uint256 _maxSupply,
        uint256 _mintPrice,
        uint256 _maxPerTx,
        uint96  _royaltyBps
    ) ERC721A("DAOgentics", "DAGENT") Ownable(msg.sender) {
        require(_maxSupply > 0, "maxSupply>0");
        require(_royaltyBps <= 1000, "royalty<=10%");
        maxSupply       = _maxSupply;
        mintPrice       = _mintPrice;
        maxPerTx        = _maxPerTx == 0 ? _maxSupply : _maxPerTx;
        royaltyBps      = _royaltyBps;
        royaltyReceiver = msg.sender;
        runtime         = msg.sender;
        mintActive      = false;
    }

    // ─────────────────────────── Public mint ────────────────────────

    /// @notice Public mint. Trait seed is derived deterministically at mint time.
    function mint(uint256 quantity) external payable {
        if (!mintActive)                               revert MintClosed();
        if (quantity == 0 || quantity > maxPerTx)      revert ExceedsMaxPerTx();
        if (_totalMinted() + quantity > maxSupply)     revert ExceedsMaxSupply();
        if (msg.value != mintPrice * quantity)         revert WrongValue();

        uint256 start = _nextTokenId();
        _mint(msg.sender, quantity);
        for (uint256 i = 0; i < quantity; i++) {
            _rollAndMint(start + i);
        }
    }

    // ─────────────────────────── Owner / runtime ────────────────────

    /// @notice Owner-mint a soulbound Genesis agent (Tier 3). Non-transferable.
    function ownerMintGenesis(address to, uint8 role) external onlyOwner {
        if (_totalMinted() + 1 > maxSupply) revert ExceedsMaxSupply();
        if (role > 3) revert InvalidTier();

        uint256 tokenId = _nextTokenId();
        _mint(to, 1);

        // Genesis mints are owner-curated, so this seed is deliberately
        // deterministic instead of random: there is no adversarial minter to
        // grind it, and it must never depend on a validator-influenced value.
        uint256 seed = uint256(keccak256(abi.encodePacked("genesis", tokenId, to)));
        traitSeed[tokenId] = seed;
        tokenTier[tokenId] = uint8(Tier.Genesis);
        tokenRole[tokenId] = role;
        emit AgentMinted(tokenId, seed, role, uint8(Tier.Genesis));
    }

    /// @notice Set the off-chain mesh runtime (may update traits). Owner only.
    function setRuntime(address _runtime) external onlyOwner {
        runtime = _runtime;
        emit RuntimeUpdated(_runtime);
    }

    /// @notice Award XP; level derives as 1 + xp/100. Emits trait update.
    function addXp(uint256 tokenId, uint256 amount) external onlyRuntime {
        tokenXp[tokenId] += amount;
        emit TraitUpdated(tokenId, TRAIT_XP, bytes32(tokenXp[tokenId]));
        emit TraitUpdated(tokenId, TRAIT_LEVEL, bytes32(_levelOf(tokenId)));
    }

    /// @notice Flip awake/dreaming state (drives sprite glow + runtime gating).
    function setAwake(uint256 tokenId, bool awake) external onlyRuntime {
        tokenAwake[tokenId] = awake;
        emit TraitUpdated(tokenId, TRAIT_STATE, awake ? bytes32(uint256(1)) : bytes32(0));
    }

    /// @notice Configure the ERC-6551 registry/implementation (Phase 0.5).
    function setTBAConfig(address _registry, address _implementation, bytes32 _salt)
        external
        onlyOwner
    {
        tbaRegistry      = _registry;
        tbaImplementation = _implementation;
        tbaSalt          = _salt;
        emit TBAConfigured(_registry, _implementation, _salt);
    }

    /// @notice ERC-6551 token-bound account address for a token (0 if unconfigured).
    ///         Canonical ERC-6551 v0.3 registry computes the create2 address from
    ///         (implementation, salt, chainId, tokenContract, tokenId).
    function tokenBoundAccount(uint256 tokenId) external view returns (address) {
        if (tbaRegistry == address(0) || tbaImplementation == address(0)) return address(0);
        return IERC6551Registry(tbaRegistry).account(
            tbaImplementation, tbaSalt, block.chainid, address(this), tokenId
        );
    }

    // ─────────────────────────── Admin ──────────────────────────────

    function setMintConfig(uint256 _mintPrice, uint256 _maxPerTx, bool _mintActive)
        external
        onlyOwner
    {
        mintPrice  = _mintPrice;
        maxPerTx   = _maxPerTx == 0 ? maxSupply : _maxPerTx;
        mintActive = _mintActive;
    }

    function setRoyalty(address _receiver, uint96 _bps) external onlyOwner {
        require(_bps <= 1000, "royalty<=10%");
        royaltyReceiver = _receiver;
        royaltyBps      = _bps;
    }

    function withdraw() external onlyOwner nonReentrant {
        (bool ok, ) = payable(owner()).call{value: address(this).balance}("");
        require(ok, "withdraw failed");
    }

    // ─────────────────────────── ERC-7496 traits ────────────────────

    function getTraitValue(uint256 tokenId, bytes32 traitKey)
        public
        view
        override
        returns (bytes32)
    {
        if (traitKey == TRAIT_ROLE)  return bytes32(uint256(tokenRole[tokenId]));
        if (traitKey == TRAIT_TIER)  return bytes32(uint256(tokenTier[tokenId]));
        if (traitKey == TRAIT_LEVEL) return bytes32(_levelOf(tokenId));
        if (traitKey == TRAIT_XP)    return bytes32(tokenXp[tokenId]);
        if (traitKey == TRAIT_STATE) return tokenAwake[tokenId] ? bytes32(uint256(1)) : bytes32(0);
        if (traitKey == TRAIT_PERKS) return bytes32(_perks(tokenId));
        return bytes32(0);
    }

    function getTraitValues(uint256 tokenId, bytes32[] calldata traitKeys)
        external
        view
        override
        returns (bytes32[] memory out)
    {
        out = new bytes32[](traitKeys.length);
        for (uint256 i = 0; i < traitKeys.length; i++) {
            out[i] = getTraitValue(tokenId, traitKeys[i]);
        }
    }

    function getTraitKeys(uint256) external pure override returns (bytes32[] memory keys) {
        keys = new bytes32[](6);
        keys[0] = TRAIT_ROLE;
        keys[1] = TRAIT_TIER;
        keys[2] = TRAIT_LEVEL;
        keys[3] = TRAIT_XP;
        keys[4] = TRAIT_STATE;
        keys[5] = TRAIT_PERKS;
    }

    function setTraitValue(uint256 tokenId, bytes32 traitKey, bytes32 value)
        external
        override
        onlyRuntime
    {
        uint256 v = uint256(value);
        if (traitKey == TRAIT_XP) {
            tokenXp[tokenId] = v;
        } else if (traitKey == TRAIT_STATE) {
            tokenAwake[tokenId] = v != 0;
        } else if (traitKey == TRAIT_LEVEL || traitKey == TRAIT_PERKS) {
            // level is derived from xp; perks are derived from tier+level. Ignore direct sets.
            return;
        } else {
            revert("readonly trait");
        }
        emit TraitUpdated(tokenId, traitKey, value);
    }

    // ─────────────────────────── Derived traits ─────────────────────

    function _levelOf(uint256 tokenId) internal view returns (uint256) {
        return 1 + tokenXp[tokenId] / 100;
    }

    /// @dev Perk bitmask (hidden perks gated by tier + level):
    ///      bit0 = x402 ultra recall free tier
    ///      bit1 = priority DREAM lane
    ///      bit2 = memory export (Lv 5+)
    ///      bit3 = cross-agent fusion rights (Lv 10+)
    function _perks(uint256 tokenId) internal view returns (uint256 mask) {
        uint256 tier = tokenTier[tokenId];
        uint256 lvl  = _levelOf(tokenId);
        if (tier >= uint8(Tier.Rare))     mask |= 1 << 0; // rare+ → x402 ultra recall
        if (tier >= uint8(Tier.Legendary)) mask |= 1 << 1; // legendary+ → priority DREAM lane
        if (tier >= uint8(Tier.Genesis))  mask |= 1 << 2; // genesis → memory export
        if (lvl >= 5)                     mask |= 1 << 2;
        if (lvl >= 10)                    mask |= 1 << 3; // Lv10+ → cross-agent fusion
    }

    // ─────────────────────────── Soulbound guard (ERC-5192 style) ───

    function _beforeTokenTransfers(
        address from,
        address to,
        uint256 startTokenId,
        uint256 quantity
    ) internal override {
        super._beforeTokenTransfers(from, to, startTokenId, quantity);
        // Genesis (Tier 3) is soulbound: block any transfer (mint is from==0, burn is to==0).
        if (from != address(0) && to != address(0)) {
            for (uint256 i = 0; i < quantity; i++) {
                if (tokenTier[startTokenId + i] == uint8(Tier.Genesis)) revert Soulbound();
            }
        }
    }

    // ─────────────────────────── Metadata (on-chain) ────────────────

    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721A, IERC721A)
        returns (string memory)
    {
        if (!_exists(tokenId)) revert URIQueryForNonexistentToken();

        string memory image = string(
            abi.encodePacked("data:image/svg+xml;base64,", Base64.encode(bytes(_renderSVG(tokenId))))
        );

        string memory json = string(abi.encodePacked(
            '{"name":"DAGENT #', tokenId.toString(), '",',
            '"description":"A D0xedDev DAOgentic - a live, memory-linked micro-agent account on Base. '
            'Driven by NEURAL_MESH. ',
            _roleName(tokenRole[tokenId]), ', ', _tierName(tokenTier[tokenId]),
            ' tier', tokenAwake[tokenId] ? ', awake."' : ', dreaming."',
            ',"image":"', image, '",',
            '"attributes":[',
                _attr("Role",  _roleName(tokenRole[tokenId])), ',',
                _attr("Tier",  _tierName(tokenTier[tokenId])), ',',
                _attr("Level", _levelOf(tokenId).toString()), ',',
                _attr("State", tokenAwake[tokenId] ? "Awake" : "Dreaming"),
            ']}'
        ));

        return string(abi.encodePacked("data:application/json;base64,", Base64.encode(bytes(json))));
    }

    function _attr(string memory t, string memory v)
        internal
        pure
        returns (string memory)
    {
        return string(abi.encodePacked('{"trait_type":"', t, '","value":"', v, '"}'));
    }

    function _roleName(uint8 role) internal pure returns (string memory) {
        if (role == uint8(Role.Researcher)) return "Researcher";
        if (role == uint8(Role.Poster))    return "Poster";
        if (role == uint8(Role.Curator))   return "Curator";
        return "Observer";
    }

    function _tierName(uint8 tier) internal pure returns (string memory) {
        if (tier == uint8(Tier.Common))    return "Common";
        if (tier == uint8(Tier.Rare))      return "Rare";
        if (tier == uint8(Tier.Legendary)) return "Legendary";
        return "Genesis";
    }

    // ─────────────────────────── On-chain pixel sprite ───────────────
    // 12x12 grid, 24px cells → 288x288 canvas. Guardian face with two small
    // square LED-matrix eyes (char lock: eyes on the FACE only, ~1/6 face width,
    // never a cube brain). Color = role; eye glow = awake/dreaming.

    uint8 private constant GRID = 12;
    uint8 private constant CELL = 24;
    uint16 private constant SIZE = 288;

    function _renderSVG(uint256 tokenId) internal view returns (string memory) {
        uint8  role  = tokenRole[tokenId];
        uint8  tier  = tokenTier[tokenId];
        bool   awake = tokenAwake[tokenId];
        uint256 seed  = traitSeed[tokenId];

        string memory body  = _bodyColor(role);
        string memory frame = _frameColor();
        string memory eye   = awake ? "39FF14" : "223311";
        string memory accent = _accentColor(tier);

        // Accumulate pixel rects.
        bytes memory cells;
        for (uint8 y = 0; y < GRID; y++) {
            for (uint8 x = 0; x < GRID; x++) {
                string memory color;
                if (_isEye(x, y)) {
                    color = eye;
                } else if (x == 0 || y == 0 || x == GRID - 1 || y == GRID - 1) {
                    color = frame;
                } else if (tier >= uint8(Tier.Rare) && _isAccent(x, y, seed)) {
                    color = accent;
                } else {
                    color = _shade(body, seed, x, y);
                }
                cells = abi.encodePacked(
                    cells,
                    '<rect x="', uint256(uint256(x) * CELL).toString(), '" y="',
                    uint256(uint256(y) * CELL).toString(), '" width="', uint256(CELL).toString(),
                    '" height="', uint256(CELL).toString(), '" fill="#', color, '"/>'
                );
            }
        }

        return string(abi.encodePacked(
            '<svg xmlns="http://www.w3.org/2000/svg" width="', uint256(SIZE).toString(),
            '" height="', uint256(SIZE).toString(), '" viewBox="0 0 ', uint256(SIZE).toString(),
            ' ', uint256(SIZE).toString(), '">',
            '<rect width="', uint256(SIZE).toString(), '" height="', uint256(SIZE).toString(),
            '" fill="#05070f"/>',
            cells,
            '</svg>'
        ));
    }

    /// @dev Two 2x2 LED eyes centered around the face (char lock).
    function _isEye(uint8 x, uint8 y) internal pure returns (bool) {
        bool left  = (x >= 4 && x <= 5) && (y >= 4 && y <= 5);
        bool right = (x >= 7 && x <= 8) && (y >= 4 && y <= 5);
        return left || right;
    }

    /// @dev Accent pixels (rare+): deterministic sparkle on the body.
    function _isAccent(uint8 x, uint8 y, uint256 seed) internal pure returns (bool) {
        if (x == 0 || y == 0 || x == GRID - 1 || y == GRID - 1) return false;
        return uint256(keccak256(abi.encodePacked(seed, x, y))) % 11 == 0;
    }

    function _bodyColor(uint8 role) internal pure returns (string memory) {
        if (role == uint8(Role.Researcher)) return "1a5a8a";
        if (role == uint8(Role.Poster))    return "2a5a1a";
        if (role == uint8(Role.Curator))   return "5a1a4a";
        return "8a6a1a"; // Observer
    }

    function _frameColor() internal pure returns (string memory) {
        return "0a1220";
    }

    function _accentColor(uint8 tier) internal pure returns (string memory) {
        if (tier >= uint8(Tier.Genesis)) return "00e5ff"; // genesis: mesh cyan
        if (tier >= uint8(Tier.Legendary)) return "d4af37"; // legendary: gold
        return "d4af37"; // rare: gold
    }

    /// @dev Subtle checker shading on the body so sprites differ deterministically.
    function _shade(string memory base, uint256 seed, uint8 x, uint8 y)
        internal
        pure
        returns (string memory)
    {
        if (uint256(keccak256(abi.encodePacked(seed, x, y))) % 5 == 0) {
            return base; // could darken here; keep single tone for clean MVP
        }
        return base;
    }

    // ─────────────────────────── IERC2981 ───────────────────────────

    function royaltyInfo(uint256, uint256 salePrice)
        external
        view
        override
        returns (address receiver, uint256 royaltyAmount)
    {
        receiver = royaltyReceiver;
        royaltyAmount = (salePrice * royaltyBps) / 10_000;
    }

    // ─────────────────────────── Interface detection ────────────────
    // v4 gotcha: must list ERC721A + IERC721A + IERC165, then add our interfaces.

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721A, IERC721A, IERC165)
        returns (bool)
    {
        return interfaceId == type(IERC2981).interfaceId
            || interfaceId == type(IERC7496).interfaceId
            || super.supportsInterface(interfaceId);
    }

    // ─────────────────────────── Internal mint helper ───────────────

    /// @dev Seed is derived from the PREVIOUS block hash, which the minter
    ///      cannot know at signing time (they cannot tell which block will
    ///      include the transaction). This raises the cost of trait grinding.
    ///      It does NOT eliminate it: a block proposer, or anyone simulating
    ///      against a known block, can still influence the result.
    ///      If traits ever gate monetary rarity, replace this with
    ///      commit-reveal or a VRF. This is not verifiable randomness.
    function _rollAndMint(uint256 tokenId) internal {
        uint256 seed = uint256(keccak256(abi.encodePacked(
            blockhash(block.number - 1), tokenId, msg.sender
        )));
        traitSeed[tokenId] = seed;

        uint8 role = uint8(seed % 4);
        uint8 tier = _rollTier(seed);
        tokenRole[tokenId] = role;
        tokenTier[tokenId] = tier;
        emit AgentMinted(tokenId, seed, role, tier);
    }

    /// @dev Rarity buckets: 88% common, 10% rare, 2% legendary (genesis is owner-only).
    function _rollTier(uint256 seed) internal pure returns (uint8) {
        uint256 r = seed % 1000;
        if (r < 880)  return uint8(Tier.Common);
        if (r < 980)  return uint8(Tier.Rare);
        return uint8(Tier.Legendary);
    }
}
