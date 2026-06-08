import { expect } from 'chai';
import { ethers, networkHelpers, parseEther, ZeroAddress, ZeroHash, keccak256, toUtf8Bytes, id } from "./helpers/setup.js";

describe('HandoffAnchor', function () {
  let anchor;
  let owner, creator, assignee, thirdParty;

  const makeHash = (n) => keccak256(toUtf8Bytes(`task-${n}`));
  const TaskStatus = { Created: 0n, Assigned: 1n, InProgress: 2n, Completed: 3n, Disputed: 4n, Cancelled: 5n };

  // Helper: expect a transaction to revert
  async function expectRevert(promise) {
    let threw = false;
    try {
      await promise;
    } catch {
      threw = true;
    }
    expect(threw, 'Expected transaction to revert').to.be.true;
  }

  // Helper: get events from a tx receipt
  async function getEvents(tx, contract, eventName) {
    const receipt = await tx.wait();
    const iface = contract.interface;
    return receipt.logs
      .map((log) => { try { return iface.parseLog(log); } catch { return null; } })
      .filter((e) => e && e.name === eventName);
  }

  beforeEach(async function () {
    [owner, creator, assignee, thirdParty] = await ethers.getSigners();
    const HandoffAnchor = await ethers.getContractFactory('HandoffAnchor');
    anchor = await HandoffAnchor.deploy(owner.address);
    await anchor.waitForDeployment();
  });

  // ── Deploy ──────────────────────────────────────────────────────────

  describe('Deployment', function () {
    it('should deploy with zero tasks', async function () {
      expect(await anchor.totalTasks()).to.equal(0n);
      expect(await anchor.totalCompleted()).to.equal(0n);
      expect(await anchor.totalDisputed()).to.equal(0n);
    });

    it('should set the deployer as owner', async function () {
      expect(await anchor.owner()).to.equal(owner.address);
    });
  });

  // ── Task Creation ───────────────────────────────────────────────────

  describe('anchorTask', function () {
    it('should create a task and increment totalTasks', async function () {
      const hash = makeHash(1);
      await anchor.connect(creator).anchorTask(hash, assignee.address, 100n, 'ipfs://meta');
      expect(await anchor.totalTasks()).to.equal(1n);

      const task = await anchor.getTask(hash);
      expect(task.creator).to.equal(creator.address);
      expect(task.assignee).to.equal(assignee.address);
      expect(task.status).to.equal(TaskStatus.Assigned);
      expect(task.bountyUsdc).to.equal(100n);
    });

    it('should emit TaskCreated event', async function () {
      const hash = makeHash(1);
      const tx = await anchor.connect(creator).anchorTask(hash, assignee.address, 50n, 'ipfs://abc');
      const events = await getEvents(tx, anchor, 'TaskCreated');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(hash);
      expect(events[0].args[1]).to.equal(creator.address);
      expect(events[0].args[2]).to.equal(assignee.address);
    });

    it('should reject a zero task hash', async function () {
      await expectRevert(
        anchor.connect(creator).anchorTask(ZeroHash, assignee.address, 0n, '')
      );
    });

    it('should reject a zero assignee address', async function () {
      await expectRevert(
        anchor.connect(creator).anchorTask(makeHash(99), ZeroAddress, 0n, '')
      );
    });

    it('should reject duplicate task hashes', async function () {
      const hash = makeHash(1);
      await anchor.connect(creator).anchorTask(hash, assignee.address, 10n, '');
      await expectRevert(anchor.connect(creator).anchorTask(hash, assignee.address, 10n, ''));
    });

    it('should add the task hash to agentTasks for the assignee', async function () {
      const hash = makeHash(1);
      await anchor.connect(creator).anchorTask(hash, assignee.address, 0n, '');
      const tasks = await anchor.getAgentTasks(assignee.address);
      expect(tasks.length).to.equal(1);
      expect(tasks[0]).to.equal(hash);
    });
  });

  // ── Task Lifecycle: create → start → complete ───────────────────────

  describe('Full lifecycle: Assigned → InProgress → Completed', function () {
    let taskHash;

    beforeEach(async function () {
      taskHash = makeHash(2);
      await anchor.connect(creator).anchorTask(taskHash, assignee.address, 200n, 'ipfs://task2');
    });

    it('should allow the assignee to start the task', async function () {
      const tx = await anchor.connect(assignee).startTask(taskHash);
      const events = await getEvents(tx, anchor, 'TaskStarted');
      expect(events.length).to.equal(1);
      const task = await anchor.getTask(taskHash);
      expect(task.status).to.equal(TaskStatus.InProgress);
    });

    it('should reject startTask from a non-assignee', async function () {
      await expectRevert(anchor.connect(thirdParty).startTask(taskHash));
    });

    it('should allow the assignee to complete the task after starting', async function () {
      await anchor.connect(assignee).startTask(taskHash);
      const proof = toUtf8Bytes('proof-of-work');
      const tx = await anchor.connect(assignee).completeTask(taskHash, proof);
      const events = await getEvents(tx, anchor, 'TaskCompleted');
      expect(events.length).to.equal(1);
      const task = await anchor.getTask(taskHash);
      expect(task.status).to.equal(TaskStatus.Completed);
      expect(task.completedAt).to.be.gt(0n);
      expect(await anchor.totalCompleted()).to.equal(1n);
    });

    it('should reject completeTask if not InProgress', async function () {
      // Task is still Assigned — skip startTask
      await expectRevert(anchor.connect(assignee).completeTask(taskHash, '0x'));
    });

    it('should reject completeTask from a non-assignee', async function () {
      await anchor.connect(assignee).startTask(taskHash);
      await expectRevert(anchor.connect(thirdParty).completeTask(taskHash, '0x'));
    });
  });

  // ── Task Dispute ────────────────────────────────────────────────────

  describe('disputeTask', function () {
    let taskHash;

    beforeEach(async function () {
      taskHash = makeHash(3);
      await anchor.connect(creator).anchorTask(taskHash, assignee.address, 0n, '');
    });

    it('should allow anyone to dispute an Assigned task', async function () {
      const tx = await anchor.connect(thirdParty).disputeTask(taskHash, 'bad actor');
      const events = await getEvents(tx, anchor, 'TaskDisputed');
      expect(events.length).to.equal(1);
      const task = await anchor.getTask(taskHash);
      expect(task.status).to.equal(TaskStatus.Disputed);
      expect(await anchor.totalDisputed()).to.equal(1n);
    });

    it('should allow anyone to dispute an InProgress task', async function () {
      await anchor.connect(assignee).startTask(taskHash);
      const tx = await anchor.connect(creator).disputeTask(taskHash, 'overdue');
      const events = await getEvents(tx, anchor, 'TaskDisputed');
      expect(events.length).to.equal(1);
    });

    it('should reject disputing a Completed task', async function () {
      await anchor.connect(assignee).startTask(taskHash);
      await anchor.connect(assignee).completeTask(taskHash, '0x');
      await expectRevert(anchor.connect(thirdParty).disputeTask(taskHash, 'too late'));
    });
  });

  // ── Task Cancellation ───────────────────────────────────────────────

  describe('cancelTask', function () {
    let taskHash;

    beforeEach(async function () {
      taskHash = makeHash(4);
      await anchor.connect(creator).anchorTask(taskHash, assignee.address, 0n, '');
    });

    it('should allow the creator to cancel the task', async function () {
      const tx = await anchor.connect(creator).cancelTask(taskHash);
      const events = await getEvents(tx, anchor, 'TaskCancelled');
      expect(events.length).to.equal(1);
      const task = await anchor.getTask(taskHash);
      expect(task.status).to.equal(TaskStatus.Cancelled);
    });

    it('should allow the contract owner to cancel any task', async function () {
      const tx = await anchor.connect(owner).cancelTask(taskHash);
      const events = await getEvents(tx, anchor, 'TaskCancelled');
      expect(events.length).to.equal(1);
    });

    it('should reject cancellation from a non-creator/non-owner', async function () {
      await expectRevert(anchor.connect(thirdParty).cancelTask(taskHash));
    });

    it('should reject cancelling a Completed task', async function () {
      await anchor.connect(assignee).startTask(taskHash);
      await anchor.connect(assignee).completeTask(taskHash, '0x');
      await expectRevert(anchor.connect(creator).cancelTask(taskHash));
    });

    it('should reject cancelling an already Cancelled task', async function () {
      await anchor.connect(creator).cancelTask(taskHash);
      await expectRevert(anchor.connect(creator).cancelTask(taskHash));
    });
  });

  // ── Pause ───────────────────────────────────────────────────────────

  describe('Pause', function () {
    it('should allow the owner to pause and unpause', async function () {
      await anchor.pause();
      expect(await anchor.paused()).to.equal(true);
      await anchor.unpause();
      expect(await anchor.paused()).to.equal(false);
    });

    it('should block anchorTask when paused', async function () {
      await anchor.pause();
      await expectRevert(
        anchor.connect(creator).anchorTask(makeHash(10), assignee.address, 0n, '')
      );
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(anchor.connect(creator).pause());
    });
  });

  // ── getTask error path ──────────────────────────────────────────────

  describe('getTask', function () {
    it('should revert for a non-existent task hash', async function () {
      await expectRevert(anchor.getTask(makeHash(999)));
    });
  });
});
