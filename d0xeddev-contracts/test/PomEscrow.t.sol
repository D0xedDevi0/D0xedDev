// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test, console} from "forge-std/Test.sol";
import {PomEscrow} from "../contracts/PomEscrow.sol";

/// @notice Minimal 6-decimals ERC-20 mimicking USDC's interface (transfer/transferFrom/approve).
contract MockUSDC {
    string public name = "Mock USDC";
    string public symbol = "USDC";
    uint8 public decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
    }
    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }
    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "insufficient");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) {
            require(allowed >= amount, "no allowance");
            allowance[from][msg.sender] = allowed - amount;
        }
        require(balanceOf[from] >= amount, "insufficient");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract PomEscrowTest is Test {
    PomEscrow escrow;
    MockUSDC usdc;

    address owner = address(0xA11CE);
    address staker = address(0xB0B);
    address challenger = address(0xC0DE);
    address stranger = address(0xD00D);

    bytes32 claimId = keccak256("claim:base-l2-scaling-round-7");
    bytes32 claim2 = keccak256("claim:second");
    uint256 ONE_USDC = 1_000_000; // 6 decimals

    function setUp() public {
        vm.startPrank(owner);
        usdc = new MockUSDC();
        escrow = new PomEscrow(address(usdc));
        vm.stopPrank();

        // Fund staker + challenger + stranger; approve escrow as staker.
        usdc.mint(staker, 1000 * ONE_USDC);
        usdc.mint(challenger, 10 * ONE_USDC);
        usdc.mint(stranger, 10 * ONE_USDC);
        vm.prank(staker);
        usdc.approve(address(escrow), type(uint256).max);
    }

    // ---------- escrowStake ----------

    function test_Stake_locksUSDC_and_recordsBond() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        assertEq(usdc.balanceOf(address(escrow)), 50 * ONE_USDC);
        assertEq(usdc.balanceOf(staker), 950 * ONE_USDC);
        (address s, uint256 amt, bool active) = escrow.bondView(claimId);
        assertEq(s, staker);
        assertEq(amt, 50 * ONE_USDC);
        assertTrue(active);
    }

    function test_Stake_emitsStaked() public {
        vm.prank(staker);
        vm.expectEmit(true, true, false, true);
        emit PomEscrow.Staked(claimId, staker, 50 * ONE_USDC);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);
    }

    function test_Stake_reverts_ifSenderNotStaker() public {
        vm.prank(stranger);
        vm.expectRevert(PomEscrow.SelfStakeOnly.selector);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);
    }

    function test_Stake_reverts_onZeroAmount() public {
        vm.prank(staker);
        vm.expectRevert(PomEscrow.ZeroAmount.selector);
        escrow.escrowStake(claimId, staker, 0);
    }

    function test_Stake_canTopUpSameClaim() public {
        vm.startPrank(staker);
        escrow.escrowStake(claimId, staker, 10 * ONE_USDC);
        escrow.escrowStake(claimId, staker, 15 * ONE_USDC);
        vm.stopPrank();
        (, uint256 amt,) = escrow.bondView(claimId);
        assertEq(amt, 25 * ONE_USDC);
    }

    function test_Stake_revertsIfDifferentStakerHijacks() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 10 * ONE_USDC);

        // stranger approved escrow too, tries to top up the same claimId
        vm.prank(stranger);
        usdc.approve(address(escrow), type(uint256).max);

        vm.prank(stranger);
        vm.expectRevert(PomEscrow.StakerMismatch.selector);
        escrow.escrowStake(claimId, stranger, 1 * ONE_USDC);
    }

    // ---------- settleSlash ----------

    function test_Slash_movesFundsToChallenger() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        escrow.settleSlash(claimId, staker, challenger, 50 * ONE_USDC);

        assertEq(usdc.balanceOf(address(escrow)), 0);
        assertEq(usdc.balanceOf(challenger), 60 * ONE_USDC); // 10 + 50
        (, uint256 amt, bool active) = escrow.bondView(claimId);
        assertEq(amt, 0);
        assertFalse(active);
    }

    function test_Slash_partialLeavesRemainderLocked() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        escrow.settleSlash(claimId, staker, challenger, 20 * ONE_USDC);

        (, uint256 amt, bool active) = escrow.bondView(claimId);
        assertEq(amt, 30 * ONE_USDC);
        assertTrue(active); // still live until remainder released
        assertEq(usdc.balanceOf(challenger), 30 * ONE_USDC);
    }

    function test_Slash_emitsSlashed() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        vm.expectEmit(true, true, true, true);
        emit PomEscrow.Slashed(claimId, staker, challenger, 40 * ONE_USDC);
        escrow.settleSlash(claimId, staker, challenger, 40 * ONE_USDC);
    }

    function test_Slash_revertsIfNotOwner() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(stranger);
        vm.expectRevert();
        escrow.settleSlash(claimId, staker, challenger, 50 * ONE_USDC);
    }

    function test_Slash_reverts_ifExceedsBond() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(PomEscrow.ExceedsBond.selector, 50 * ONE_USDC, 51 * ONE_USDC));
        escrow.settleSlash(claimId, staker, challenger, 51 * ONE_USDC);
    }

    function test_Slash_reverts_onInactiveBond() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(PomEscrow.NotActive.selector, claimId));
        escrow.settleSlash(claimId, staker, challenger, 1 * ONE_USDC);
    }

    function test_Slash_reverts_onSelfSlash() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        vm.expectRevert(PomEscrow.SelfSlash.selector);
        escrow.settleSlash(claimId, staker, staker, 50 * ONE_USDC);
    }

    function test_Slash_reverts_onZeroChallenger() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        vm.expectRevert(PomEscrow.ZeroAddress.selector);
        escrow.settleSlash(claimId, staker, address(0), 50 * ONE_USDC);
    }

    // ---------- releaseStake ----------

    function test_Release_returnsFullBond() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        escrow.releaseStake(claimId, staker);

        assertEq(usdc.balanceOf(address(escrow)), 0);
        assertEq(usdc.balanceOf(staker), 1000 * ONE_USDC); // full refund
        (, uint256 amt, bool active) = escrow.bondView(claimId);
        assertEq(amt, 0);
        assertFalse(active);
    }

    function test_Release_afterPartialSlash_returnsRemainder() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);
        vm.prank(owner);
        escrow.settleSlash(claimId, staker, challenger, 30 * ONE_USDC);

        vm.prank(owner);
        escrow.releaseStake(claimId, staker);

        assertEq(usdc.balanceOf(staker), 970 * ONE_USDC); // 950 + 20 remainder
        assertEq(usdc.balanceOf(challenger), 40 * ONE_USDC);
    }

    function test_Release_emitsReleased() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        vm.expectEmit(true, true, false, true);
        emit PomEscrow.Released(claimId, staker, 50 * ONE_USDC);
        escrow.releaseStake(claimId, staker);
    }

    function test_Release_revertsIfNotOwner() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(stranger);
        vm.expectRevert();
        escrow.releaseStake(claimId, staker);
    }

    function test_Release_revertsIfStakerTriesSelfRelease() public {
        // Critical invariant: staker cannot withdraw while live, else slashing is toothless.
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(staker);
        vm.expectRevert();
        escrow.releaseStake(claimId, staker);
    }

    function test_Release_revertsOnAlreadyReleased() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);
        vm.prank(owner);
        escrow.releaseStake(claimId, staker);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(PomEscrow.NotActive.selector, claimId));
        escrow.releaseStake(claimId, staker);
    }

    function test_Release_revertsOnWrongStaker() public {
        vm.prank(staker);
        escrow.escrowStake(claimId, staker, 50 * ONE_USDC);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(PomEscrow.NotActive.selector, claimId));
        escrow.releaseStake(claimId, stranger);
    }

    // ---------- isolation + recovery ----------

    function test_BondsAreIsolatedByClaimId() public {
        vm.startPrank(staker);
        escrow.escrowStake(claimId, staker, 10 * ONE_USDC);
        escrow.escrowStake(claim2, staker, 90 * ONE_USDC);
        vm.stopPrank();

        vm.prank(owner);
        escrow.settleSlash(claimId, staker, challenger, 10 * ONE_USDC);

        // claim2 untouched
        (, uint256 amt, bool active) = escrow.bondView(claim2);
        assertEq(amt, 90 * ONE_USDC);
        assertTrue(active);
    }

    function test_RecoverToken_protectsUSDC() public {
        vm.prank(owner);
        vm.expectRevert("USDC_PROTECTED");
        escrow.recoverToken(address(usdc), owner, 1);
    }
}
