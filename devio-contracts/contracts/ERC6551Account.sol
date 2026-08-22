// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

// ─────────────────────────────────────────────────────────────────────────────
//  ERC6551Account — the "each DAGENT is a real wallet" primitive.
//  Token-bound account implementation (ERC-6551 v0.3). Every DAGENT NFT deploys
//  a proxy of this via the canonical registry. The proxy owns its own assets
//  (ETH / DEVIO / x402 paid calls) and the NFT holder is the signer/owner:
//    - can be tipped / receive payments directly to the agent's address
//    - holder authorizes execution (buy/swap/pay x402/mint) through `execute()`
//    - owner() is always the current holder of the bound NFT (survives transfer)
//  Implements: IERC165, IERC1271 (EIP-1271 signature validation), IERC6551Account,
//              IERC6551Executable (execute), ERC-4337? no — keep minimal & auditable.
//
//  Security posture: single non-reentrant `execute` that only the owner may call;
//  every external call re-checks `_isValidSigner`. No hardcoded allowances.
// ─────────────────────────────────────────────────────────────────────────────

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/interfaces/IERC1271.sol";
import "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice ERC-6551 account interface (minimal, standard shape).
interface IERC6551Account {
    receive() external payable;

    function token()
        external
        view
        returns (uint256 chainId, address tokenContract, uint256 tokenId);

    function state() external view returns (uint256);

    function isValidSigner(address signer, bytes calldata context)
        external
        view
        returns (bytes4 magicValue);
}

/// @notice ERC-6551 executable interface.
interface IERC6551Executable {
    function execute(address to, uint256 value, bytes calldata data, uint8 operation)
        external
        payable
        returns (bytes memory result);
}

contract ERC6551Account is
    IERC165,
    IERC1271,
    IERC6551Account,
    IERC6551Executable,
    ReentrancyGuard
{
    /// @dev Immutable at construction (proxy created at chain's runtime).
    uint256 immutable deploymentChainId;

    /// @dev Monotonic execution nonce — drives DREAM-state replay protection.
    uint256 public override state;

    constructor() {
        deploymentChainId = block.chainid;
    }

    receive() external payable override {}

    /// @dev Only the current NFT owner may execute. Rechecks signer (not just
    ///      msg.sender) so external signature-based calls still validate.
    function _isValidSigner(address signer) internal view virtual returns (bool) {
        return signer == owner();
    }

    function execute(address to, uint256 value, bytes calldata data, uint8 operation)
        external
        payable
        virtual
        override
        nonReentrant
        returns (bytes memory result)
    {
        require(_isValidSigner(msg.sender), "Invalid signer");
        require(operation == 0, "Only call operations supported");

        ++state;

        bool success;
        (success, result) = to.call{value: value}(data);
        if (!success) {
            assembly {
                revert(add(result, 32), mload(result))
            }
        }
    }

    function isValidSigner(address signer, bytes calldata)
        external
        view
        virtual
        override
        returns (bytes4)
    {
        return _isValidSigner(signer) ? IERC6551Account.isValidSigner.selector : bytes4(0);
    }

    /// @dev EIP-1271 — lets the agent's wallet validate signed data (e.g. an
    ///      x402 signed request). Signature checked against the NFT owner.
    function isValidSignature(bytes32 hash, bytes memory signature)
        external
        view
        virtual
        override
        returns (bytes4 magicValue)
    {
        bool valid = SignatureChecker.isValidSignatureNow(owner(), hash, signature);
        if (valid) {
            return IERC1271.isValidSignature.selector;
        }
        return bytes4(0);
    }

    function supportsInterface(bytes4 interfaceId)
        external
        pure
        virtual
        override
        returns (bool)
    {
        return interfaceId == type(IERC165).interfaceId
            || interfaceId == type(IERC6551Account).interfaceId
            || interfaceId == type(IERC6551Executable).interfaceId
            || interfaceId == type(IERC1271).interfaceId;
    }

    /// @dev ERC-6551 token() reads the immutable footer the registry bakes into
    ///      the proxy bytecode (chainId, tokenContract, tokenId at 0x4d/0x6c).
    function token()
        public
        view
        virtual
        override
        returns (uint256, address, uint256)
    {
        bytes memory footer = new bytes(0x60);
        assembly {
            extcodecopy(address(), add(footer, 0x20), 0x4d, 0x60)
        }
        return abi.decode(footer, (uint256, address, uint256));
    }

    /// @dev The account's owner is the current holder of the bound NFT.
    function owner() public view virtual returns (address) {
        (uint256 chainId, address tokenContract, uint256 tokenId) = token();
        if (chainId != deploymentChainId) return address(0);
        try IERC721(tokenContract).ownerOf(tokenId) returns (address o) {
            return o;
        } catch {
            return address(0);
        }
    }
}
