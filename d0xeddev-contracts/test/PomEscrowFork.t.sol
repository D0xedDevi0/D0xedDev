// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test, console} from "forge-std/Test.sol";
import {PomEscrow} from "../contracts/PomEscrow.sol";

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
    function decimals() external view returns (uint8);
}

/// @notice Fork test against REAL Base mainnet USDC (0x8335...2913), proving the
///         contract's transferFrom/transfer path works against the actual bridged
///         USDC implementation — not just the unit-test mock.
///         Run: forge test --match-contract PomEscrowForkTest --fork-url https://mainnet.base.org -vvv
contract PomEscrowForkTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    PomEscrow escrow;
    address owner = address(0xA11CE);
    address staker = address(0xB0B);
    address challenger = address(0xC0DE);

    function setUp() public {
        require(block.chainid == 8453, "must fork Base mainnet (8453)");
        require(IERC20(USDC).decimals() == 6, "USDC must be 6 decimals");

        vm.startPrank(owner);
        escrow = new PomEscrow(USDC);
        vm.stopPrank();

        // forge-std deal() supports ERC-20: writes the balanceOf storage slot.
        deal(USDC, staker, 1000 * 1e6);
        vm.prank(staker);
        IERC20(USDC).approve(address(escrow), type(uint256).max);
    }

    function test_Fork_realUSDC_fullLifecycle() public {
        bytes32 claimId = keccak256("fork-claim-real-usdc");
        uint256 stakeAmt = 50 * 1e6; // 50 USDC

        vm.prank(staker);
        escrow.escrowStake(claimId, staker, stakeAmt);

        // USDC actually moved into escrow.
        assertEq(IERC20(USDC).balanceOf(address(escrow)), stakeAmt);
        (address s, uint256 amt, bool active) = escrow.bondView(claimId);
        assertEq(s, staker);
        assertEq(amt, stakeAmt);
        assertTrue(active);

        // Slash full bond to challenger via the settlement relay (owner).
        vm.prank(owner);
        escrow.settleSlash(claimId, staker, challenger, stakeAmt);

        assertEq(IERC20(USDC).balanceOf(challenger), stakeAmt);
        assertEq(IERC20(USDC).balanceOf(address(escrow)), 0);
        (, uint256 amt2, bool active2) = escrow.bondView(claimId);
        assertEq(amt2, 0);
        assertFalse(active2);
    }

    function test_Fork_releaseReturnsBond() public {
        bytes32 claimId = keccak256("fork-release-real-usdc");
        uint256 stakeAmt = 25 * 1e6;

        vm.prank(staker);
        escrow.escrowStake(claimId, staker, stakeAmt);

        uint256 before = IERC20(USDC).balanceOf(staker);
        vm.prank(owner);
        escrow.releaseStake(claimId, staker);

        assertEq(IERC20(USDC).balanceOf(staker), before + stakeAmt);
        assertEq(IERC20(USDC).balanceOf(address(escrow)), 0);
    }
}
