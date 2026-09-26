// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {AgentWorkEscrow} from "../contracts/AgentWorkEscrow.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

contract MockNFT is ERC721 {
    constructor() ERC721("Mock NFT", "MOCK") {}

    function mint(address to, uint256 tokenId) external {
        _mint(to, tokenId);
    }
}

/// @notice A contract depositor with NO IERC721Receiver at all, to prove token
///         returns do not brick (they use plain transferFrom, not safeTransferFrom).
contract ContractDepositor {
    function depositInto(
        AgentWorkEscrow escrow,
        address nft,
        uint256 id,
        address worker,
        uint64 dl,
        bytes32 task
    ) external payable returns (uint256) {
        ERC721(nft).approve(address(escrow), id);
        return escrow.deposit{value: msg.value}(nft, id, worker, dl, task);
    }

    function acceptJob(AgentWorkEscrow escrow, uint256 jobId) external {
        escrow.accept(jobId);
    }
}

contract AgentWorkEscrowTest is Test {
    AgentWorkEscrow escrow;
    MockNFT nft;

    address depositor = address(0xA11CE);
    address worker = address(0xB0B);
    address resolver = address(0xCAFE);
    address stranger = address(0xDEAD);

    uint64 constant WINDOW = 3 days;
    uint64 deadline;
    bytes32 constant TASK = keccak256("rewrite my contract + audit");
    bytes32 constant PROOF = keccak256("delivered: commit + report");

    function setUp() public {
        vm.warp(1_700_000_000);
        escrow = new AgentWorkEscrow(WINDOW, address(this));
        escrow.setResolver(resolver, true);
        nft = new MockNFT();
        deadline = uint64(block.timestamp) + 7 days;

        nft.mint(depositor, 1);
        vm.deal(depositor, 100 ether);
        vm.deal(stranger, 100 ether);
    }

    function _deposit() internal returns (uint256 jobId) {
        vm.startPrank(depositor);
        nft.approve(address(escrow), 1);
        jobId = escrow.deposit{value: 1 ether}(address(nft), 1, worker, deadline, TASK);
        vm.stopPrank();
    }

    // ------------------------------------------------------------ deposit

    function testDepositHoldsTokenAndFee() public {
        uint256 jobId = _deposit();

        assertEq(jobId, 1);
        assertEq(nft.ownerOf(1), address(escrow));
        assertEq(address(escrow).balance, 1 ether);
        assertEq(escrow.jobOf(address(nft), 1), jobId);

        (
            address dep,
            address wrk,
            address col,
            uint96 fee,
            uint64 dl,
            uint64 deliveredAt,
            uint256 tokenId,
            bytes32 taskHash,
            ,
            AgentWorkEscrow.Status status,

        ) = escrow.jobs(jobId);
        assertEq(dep, depositor);
        assertEq(wrk, worker);
        assertEq(col, address(nft));
        assertEq(fee, 1 ether);
        assertEq(dl, deadline);
        assertEq(deliveredAt, 0);
        assertEq(tokenId, 1);
        assertEq(taskHash, TASK);
        assertEq(uint8(status), uint8(AgentWorkEscrow.Status.Open));
    }

    function testDepositRejectsPastDeadline() public {
        vm.startPrank(depositor);
        nft.approve(address(escrow), 1);
        vm.expectRevert(AgentWorkEscrow.BadArgs.selector);
        escrow.deposit{value: 1 ether}(address(nft), 1, worker, uint64(block.timestamp), TASK);
        vm.stopPrank();
    }

    function testDepositRejectsZeroWorkerAndOversizeWindow() public {
        vm.startPrank(depositor);
        nft.approve(address(escrow), 1);
        vm.expectRevert(AgentWorkEscrow.BadArgs.selector);
        escrow.deposit{value: 1 ether}(address(nft), 1, address(0), deadline, TASK);
        vm.expectRevert(AgentWorkEscrow.BadArgs.selector);
        escrow.deposit{value: 1 ether}(
            address(nft),
            1,
            worker,
            uint64(block.timestamp + 400 days),
            TASK
        );
        vm.stopPrank();
    }

    function testTokenCannotBeDoubleEscrowed() public {
        _deposit();
        vm.startPrank(depositor);
        vm.expectRevert(AgentWorkEscrow.TokenLocked.selector);
        escrow.deposit{value: 0}(address(nft), 1, worker, deadline, TASK);
        vm.stopPrank();
    }

    // ----------------------------------------------------------- delivery

    function testOnlyWorkerCanDeliver() public {
        uint256 jobId = _deposit();
        vm.prank(stranger);
        vm.expectRevert(AgentWorkEscrow.NotWorker.selector);
        escrow.deliver(jobId, PROOF);
    }

    function testDeliverAfterDeadlineReverts() public {
        uint256 jobId = _deposit();
        vm.warp(deadline + 1);
        vm.prank(worker);
        vm.expectRevert(AgentWorkEscrow.PastDeadline.selector);
        escrow.deliver(jobId, PROOF);
    }

    function testAcceptReturnsTokenAndPaysWorker() public {
        uint256 jobId = _deposit();
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);

        uint256 workerBefore = worker.balance;
        vm.prank(depositor);
        escrow.accept(jobId);

        assertEq(nft.ownerOf(1), depositor);
        assertEq(worker.balance, workerBefore + 1 ether);
        assertEq(address(escrow).balance, 0);
        assertEq(escrow.jobOf(address(nft), 1), 0);

        (,,,,,,,, bytes32 deliveryHash, AgentWorkEscrow.Status status, bool feeToWorker) = escrow
            .jobs(jobId);
        assertEq(deliveryHash, PROOF);
        assertEq(uint8(status), uint8(AgentWorkEscrow.Status.Settled));
        assertTrue(feeToWorker);
    }

    function testOnlyDepositorCanAccept() public {
        uint256 jobId = _deposit();
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);
        vm.prank(stranger);
        vm.expectRevert(AgentWorkEscrow.NotDepositor.selector);
        escrow.accept(jobId);
    }

    // ------------------------------------------------------------ reclaim

    function testReclaimBeforeDeadlineReverts() public {
        uint256 jobId = _deposit();
        vm.prank(depositor);
        vm.expectRevert(AgentWorkEscrow.TooEarly.selector);
        escrow.reclaim(jobId);
    }

    function testReclaimAfterDeadlineReturnsEverything() public {
        uint256 jobId = _deposit();
        uint256 depositorBefore = depositor.balance;
        vm.warp(deadline + 1);

        vm.prank(depositor);
        escrow.reclaim(jobId);

        assertEq(nft.ownerOf(1), depositor);
        assertEq(depositor.balance, depositorBefore + 1 ether);
        assertEq(address(escrow).balance, 0);
        assertEq(escrow.jobOf(address(nft), 1), 0);
        (,,,,,,,,, AgentWorkEscrow.Status status,) = escrow.jobs(jobId);
        assertEq(uint8(status), uint8(AgentWorkEscrow.Status.Reclaimed));
    }

    function testWorkerCannotDeliverAfterDepositorReclaims() public {
        uint256 jobId = _deposit();
        vm.warp(deadline + 1);
        vm.prank(depositor);
        escrow.reclaim(jobId);
        vm.prank(worker);
        vm.expectRevert(AgentWorkEscrow.BadStatus.selector);
        escrow.deliver(jobId, PROOF);
    }

    // -------------------------------------------------------- stale settle

    function testStaleSettlePaysWorkerAfterWindow() public {
        uint256 jobId = _deposit();
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);

        vm.warp(block.timestamp + WINDOW + 1);
        uint256 workerBefore = worker.balance;
        vm.prank(stranger);
        escrow.settleStale(jobId);

        assertEq(nft.ownerOf(1), depositor);
        assertEq(worker.balance, workerBefore + 1 ether);
    }

    function testStaleSettleTooEarlyReverts() public {
        uint256 jobId = _deposit();
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);
        vm.expectRevert(AgentWorkEscrow.TooEarly.selector);
        escrow.settleStale(jobId);
    }

    // ------------------------------------------------------------- dispute

    function testDisputePaysWorkerWhenResolverRulesForWorker() public {
        uint256 jobId = _deposit();
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);

        vm.prank(depositor);
        escrow.dispute(jobId);

        uint256 workerBefore = worker.balance;
        vm.prank(resolver);
        escrow.resolveDispute(jobId, true);

        assertEq(nft.ownerOf(1), depositor);
        assertEq(worker.balance, workerBefore + 1 ether);
    }

    function testDisputeRefundsDepositorWhenResolverRulesAgainstWorker() public {
        uint256 jobId = _deposit();
        uint256 depositorBefore = depositor.balance;
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);

        vm.prank(depositor);
        escrow.dispute(jobId);

        vm.prank(resolver);
        escrow.resolveDispute(jobId, false);

        assertEq(nft.ownerOf(1), depositor);
        assertEq(depositor.balance, depositorBefore + 1 ether);
        assertEq(address(escrow).balance, 0);
    }

    function testOnlyResolverCanResolve() public {
        uint256 jobId = _deposit();
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);
        vm.prank(depositor);
        escrow.dispute(jobId);
        vm.prank(stranger);
        vm.expectRevert(AgentWorkEscrow.NotResolver.selector);
        escrow.resolveDispute(jobId, false);
    }

    function testDisputeAfterWindowReverts() public {
        uint256 jobId = _deposit();
        vm.prank(worker);
        escrow.deliver(jobId, PROOF);
        vm.warp(block.timestamp + WINDOW + 1);
        vm.prank(depositor);
        vm.expectRevert(AgentWorkEscrow.WindowOpen.selector);
        escrow.dispute(jobId);
    }

    // -------------------------------------------------------------- safety

    function testEscrowHoldsNoFundsAfterAnyTerminalState() public {
        uint256 jobId = _deposit();
        vm.warp(deadline + 1);
        vm.prank(depositor);
        escrow.reclaim(jobId);
        assertEq(address(escrow).balance, 0);
    }

    function testContractDepositorWithoutReceiverGetsTokenBack() public {
        ContractDepositor smart = new ContractDepositor();
        nft.mint(address(smart), 2);
        vm.deal(address(smart), 1 ether);

        uint256 jobId = smart.depositInto{value: 1 ether}(
            escrow,
            address(nft),
            2,
            worker,
            deadline,
            TASK
        );
        assertEq(nft.ownerOf(2), address(escrow));

        vm.prank(worker);
        escrow.deliver(jobId, PROOF);
        smart.acceptJob(escrow, jobId);

        assertEq(nft.ownerOf(2), address(smart));
        assertEq(address(escrow).balance, 0);
    }

    function testFuzz_FeeAlwaysLeavesEscrow(uint96 fee, bool payWorker) public {
        fee = uint96(bound(fee, 0, 10 ether));
        vm.deal(depositor, uint256(fee));
        vm.startPrank(depositor);
        nft.approve(address(escrow), 1);
        uint256 jobId = escrow.deposit{value: fee}(address(nft), 1, worker, deadline, TASK);
        vm.stopPrank();

        vm.prank(worker);
        escrow.deliver(jobId, PROOF);
        vm.prank(depositor);
        escrow.dispute(jobId);
        vm.prank(resolver);
        escrow.resolveDispute(jobId, payWorker);

        assertEq(address(escrow).balance, 0);
        assertEq(nft.ownerOf(1), depositor);
    }
}
