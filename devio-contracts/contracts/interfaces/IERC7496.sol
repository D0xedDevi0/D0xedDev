// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

/// @title IERC7496 — NFT Dynamic Traits (minimal on-chain trait interface)
/// @notice Extension to ERC-721 exposing mutable on-chain traits as bytes32 key/values.
///         Mirrors the EIP-7496 shape so marketplaces/contracts can read & mutate
///         token capabilities without trusting off-chain metadata.
interface IERC7496 {
    /// @notice Read a single trait for a token.
    function getTraitValue(uint256 tokenId, bytes32 traitKey) external view returns (bytes32 traitValue);

    /// @notice Read many traits for a token in one call.
    function getTraitValues(uint256 tokenId, bytes32[] calldata traitKeys)
        external
        view
        returns (bytes32[] memory traitValues);

    /// @notice All trait keys a token exposes.
    function getTraitKeys(uint256 tokenId) external view returns (bytes32[] memory traitKeys);

    /// @notice Set a trait value (permissioned — runtime/owner only in DAGENT).
    function setTraitValue(uint256 tokenId, bytes32 traitKey, bytes32 traitValue) external;
}
