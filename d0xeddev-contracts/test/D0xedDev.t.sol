// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import "forge-std/Test.sol";
import "../contracts/D0xedDev.sol";

/// @title D0xedDev Foundry tests + gas probe
/// @notice Complements the Hardhat suite; run with `forge test --gas-report`
///         to see per-function gas, or the GasProbe script for the batch-mint
///         flat-curve numbers.
contract D0xedDevTest is Test {
    D0xedDev public token;
    address public deployer = address(0xBEEF);
    address public alice = address(0xA11CE);

    function setUp() public {
        vm.prank(deployer);
        token = new D0xedDev(10_000, 0, 50, "ipfs://test/", 500);
        vm.prank(deployer);
        token.setMintConfig(0, 50, true); // free, active
        vm.deal(alice, 100 ether);
    }

    function testMintQty1() public {
        vm.prank(alice);
        token.mint(1);
        assertEq(token.balanceOf(alice), 1);
    }

    function testMintQty10() public {
        vm.prank(alice);
        token.mint(10);
        assertEq(token.balanceOf(alice), 10);
    }

    function testMintQty50() public {
        vm.prank(alice);
        token.mint(50);
        assertEq(token.balanceOf(alice), 50);
    }

    function testOwnerMint() public {
        vm.prank(deployer);
        token.ownerMint(alice, 10);
        assertEq(token.balanceOf(alice), 10);
    }

    function testRoyalty() public {
        (address recv, uint256 amt) = token.royaltyInfo(0, 10_000);
        assertEq(recv, deployer);
        assertEq(amt, 500);
    }

    function testSupportsInterface() public {
        assertTrue(token.supportsInterface(0x2a55205a)); // ERC2981
        assertTrue(token.supportsInterface(0x80ac58cd)); // ERC721
        assertFalse(token.supportsInterface(0xffffffff));
    }

    function testLinkHelixa() public {
        vm.prank(deployer);
        token.ownerMint(alice, 1); // token 0
        vm.prank(deployer);
        token.linkHelixa(0, 59322, 1);
        assertEq(token.tokenHelixaAgentId(0), 59322);
        assertEq(token.tokenKind(0), 1);
    }
}
