import { expect } from 'chai';
import { ethers, networkHelpers, parseEther, ZeroAddress, ZeroHash, keccak256, toUtf8Bytes, id } from "./helpers/setup.js";

describe('DevioStaking', function () {
  let staking;
  let mockDevio;
  let owner, agent1, agent2;

  const ONE_DEVIO = parseEther('1');
  const COOLDOWN = 7 * 24 * 60 * 60; // 7 days in seconds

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
    [owner, agent1, agent2] = await ethers.getSigners();

    const MockERC20 = await ethers.getContractFactory('MockERC20');
    mockDevio = await MockERC20.deploy('Mock DEVIO', 'DEVIO', 18);
    await mockDevio.waitForDeployment();

    const DevioStaking = await ethers.getContractFactory('DevioStaking');
    staking = await DevioStaking.deploy(await mockDevio.getAddress());
    await staking.waitForDeployment();

    // Mint generous DEVIO to agents
    const supply = parseEther('10000000');
    await mockDevio.mint(agent1.address, supply);
    await mockDevio.mint(agent2.address, supply);

    // Approve staking contract
    await mockDevio.connect(agent1).approve(await staking.getAddress(), supply);
    await mockDevio.connect(agent2).approve(await staking.getAddress(), supply);
  });

  // ── Deployment ─────────────────────────────────────────────────────

  describe('Deployment', function () {
    it('should set the deployer as owner', async function () {
      expect(await staking.owner()).to.equal(owner.address);
    });

    it('should store the devio token address', async function () {
      expect(await staking.devio()).to.equal(await mockDevio.getAddress());
    });

    it('should start unpaused', async function () {
      expect(await staking.paused()).to.equal(false);
    });

    it('should initialise totalStaked to zero', async function () {
      expect(await staking.totalStaked()).to.equal(0n);
    });

    it('should expose correct constant values', async function () {
      expect(await staking.COOLDOWN_PERIOD()).to.equal(BigInt(COOLDOWN));
      expect(await staking.TIER1_THRESHOLD()).to.equal(parseEther('1000'));
      expect(await staking.TIER2_THRESHOLD()).to.equal(parseEther('10000'));
      expect(await staking.TIER3_THRESHOLD()).to.equal(parseEther('100000'));
    });

    it('should revert deployment if devio address is zero', async function () {
      const DevioStaking = await ethers.getContractFactory('DevioStaking');
      await expectRevert(DevioStaking.deploy(ZeroAddress));
    });
  });

  // ── stake ──────────────────────────────────────────────────────────

  describe('stake', function () {
    it('should transfer DEVIO from caller to contract', async function () {
      const amount = parseEther('500');
      const before = await mockDevio.balanceOf(await staking.getAddress());
      await staking.connect(agent1).stake(amount);
      const after = await mockDevio.balanceOf(await staking.getAddress());
      expect(after - before).to.equal(amount);
    });

    it('should update totalStaked', async function () {
      const amount = parseEther('500');
      await staking.connect(agent1).stake(amount);
      expect(await staking.totalStaked()).to.equal(amount);
    });

    it('should record staked amount in getStake', async function () {
      const amount = parseEther('1000');
      await staking.connect(agent1).stake(amount);
      const [staked] = await staking.getStake(agent1.address);
      expect(staked).to.equal(amount);
    });

    it('should set stakedAt on first stake', async function () {
      await staking.connect(agent1).stake(ONE_DEVIO);
      const [, stakedAt] = await staking.getStake(agent1.address);
      expect(stakedAt).to.be.gt(0n);
    });

    it('should accumulate on repeated stakes', async function () {
      const amount = parseEther('500');
      await staking.connect(agent1).stake(amount);
      await staking.connect(agent1).stake(amount);
      const [staked] = await staking.getStake(agent1.address);
      expect(staked).to.equal(amount * 2n);
    });

    it('should emit Staked event', async function () {
      const amount = parseEther('1000');
      const tx = await staking.connect(agent1).stake(amount);
      const events = await getEvents(tx, staking, 'Staked');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(agent1.address);
      expect(events[0].args[1]).to.equal(amount);
      expect(events[0].args[2]).to.equal(amount);
    });

    it('should revert on zero amount', async function () {
      await expectRevert(staking.connect(agent1).stake(0n));
    });

    it('should revert when paused', async function () {
      await staking.pause();
      await expectRevert(staking.connect(agent1).stake(ONE_DEVIO));
    });
  });

  // ── startUnstake ───────────────────────────────────────────────────

  describe('startUnstake', function () {
    const stakeAmount = parseEther('2000');

    beforeEach(async function () {
      await staking.connect(agent1).stake(stakeAmount);
    });

    it('should reduce staked amount', async function () {
      const unstakeAmount = parseEther('500');
      await staking.connect(agent1).startUnstake(unstakeAmount);
      const [staked] = await staking.getStake(agent1.address);
      expect(staked).to.equal(stakeAmount - unstakeAmount);
    });

    it('should set pendingUnstake', async function () {
      const unstakeAmount = parseEther('500');
      await staking.connect(agent1).startUnstake(unstakeAmount);
      const [, , pending] = await staking.getStake(agent1.address);
      expect(pending).to.equal(unstakeAmount);
    });

    it('should set cooldownStartedAt', async function () {
      await staking.connect(agent1).startUnstake(ONE_DEVIO);
      const [, , , cooldownStartedAt] = await staking.getStake(agent1.address);
      expect(cooldownStartedAt).to.be.gt(0n);
    });

    it('should emit CooldownStarted event', async function () {
      const unstakeAmount = parseEther('1000');
      const tx = await staking.connect(agent1).startUnstake(unstakeAmount);
      const events = await getEvents(tx, staking, 'CooldownStarted');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(agent1.address);
      expect(events[0].args[1]).to.equal(unstakeAmount);
    });

    it('should revert on zero amount', async function () {
      await expectRevert(staking.connect(agent1).startUnstake(0n));
    });

    it('should revert if amount exceeds staked balance', async function () {
      await expectRevert(
        staking.connect(agent1).startUnstake(stakeAmount + 1n)
      );
    });

    it('should revert when paused', async function () {
      await staking.pause();
      await expectRevert(staking.connect(agent1).startUnstake(ONE_DEVIO));
    });
  });

  // ── unstake ────────────────────────────────────────────────────────

  describe('unstake', function () {
    const stakeAmount = parseEther('2000');
    const unstakeAmount = parseEther('500');

    beforeEach(async function () {
      await staking.connect(agent1).stake(stakeAmount);
      await staking.connect(agent1).startUnstake(unstakeAmount);
    });

    it('should revert if cooldown has not elapsed', async function () {
      await expectRevert(staking.connect(agent1).unstake());
    });

    it('should succeed after 7-day cooldown', async function () {
      await networkHelpers.time.increase(COOLDOWN);
      await networkHelpers.mine();
      await staking.connect(agent1).unstake();
      const [, , pending] = await staking.getStake(agent1.address);
      expect(pending).to.equal(0n);
    });

    it('should transfer DEVIO back to agent after cooldown', async function () {
      await networkHelpers.time.increase(COOLDOWN);
      await networkHelpers.mine();
      const before = await mockDevio.balanceOf(agent1.address);
      await staking.connect(agent1).unstake();
      const after = await mockDevio.balanceOf(agent1.address);
      expect(after - before).to.equal(unstakeAmount);
    });

    it('should decrease totalStaked after unstake', async function () {
      await networkHelpers.time.increase(COOLDOWN);
      await networkHelpers.mine();
      const totalBefore = await staking.totalStaked();
      await staking.connect(agent1).unstake();
      const totalAfter = await staking.totalStaked();
      expect(totalBefore - totalAfter).to.equal(unstakeAmount);
    });

    it('should emit Unstaked event', async function () {
      await networkHelpers.time.increase(COOLDOWN);
      await networkHelpers.mine();
      const tx = await staking.connect(agent1).unstake();
      const events = await getEvents(tx, staking, 'Unstaked');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(agent1.address);
      expect(events[0].args[1]).to.equal(unstakeAmount);
    });

    it('should revert if no pending unstake', async function () {
      await expectRevert(staking.connect(agent2).unstake());
    });

    it('should revert when paused', async function () {
      await networkHelpers.time.increase(COOLDOWN);
      await networkHelpers.mine();
      await staking.pause();
      await expectRevert(staking.connect(agent1).unstake());
    });
  });

  // ── getBoostMultiplier ─────────────────────────────────────────────

  describe('getBoostMultiplier', function () {
    it('should return 1x for zero stake', async function () {
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('1'));
    });

    it('should return 1x for stake below 1,000 DEVIO', async function () {
      await staking.connect(agent1).stake(parseEther('999'));
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('1'));
    });

    it('should return 1.5x for stake of exactly 1,000 DEVIO', async function () {
      await staking.connect(agent1).stake(parseEther('1000'));
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('1.5'));
    });

    it('should return 1.5x for stake between 1,000 and 9,999 DEVIO', async function () {
      await staking.connect(agent1).stake(parseEther('5000'));
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('1.5'));
    });

    it('should return 2x for stake of exactly 10,000 DEVIO', async function () {
      await staking.connect(agent1).stake(parseEther('10000'));
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('2'));
    });

    it('should return 2x for stake between 10,000 and 99,999 DEVIO', async function () {
      await staking.connect(agent1).stake(parseEther('50000'));
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('2'));
    });

    it('should return 3x for stake of exactly 100,000 DEVIO', async function () {
      await staking.connect(agent1).stake(parseEther('100000'));
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('3'));
    });

    it('should return 3x for stake above 100,000 DEVIO', async function () {
      await staking.connect(agent1).stake(parseEther('500000'));
      const mult = await staking.getBoostMultiplier(agent1.address);
      expect(mult).to.equal(parseEther('3'));
    });
  });

  // ── Pause / Unpause ────────────────────────────────────────────────

  describe('Pause / Unpause', function () {
    it('should allow owner to pause', async function () {
      await staking.pause();
      expect(await staking.paused()).to.equal(true);
    });

    it('should allow owner to unpause', async function () {
      await staking.pause();
      await staking.unpause();
      expect(await staking.paused()).to.equal(false);
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(staking.connect(agent1).pause());
    });

    it('should reject unpause() from non-owner', async function () {
      await staking.pause();
      await expectRevert(staking.connect(agent1).unpause());
    });
  });

  // ── emergencyWithdraw ──────────────────────────────────────────────

  describe('emergencyWithdraw', function () {
    it('should revert when not paused', async function () {
      await staking.connect(agent1).stake(ONE_DEVIO);
      await expectRevert(staking.emergencyWithdraw());
    });

    it('should allow owner to withdraw all DEVIO when paused', async function () {
      const amount = parseEther('1000');
      await staking.connect(agent1).stake(amount);
      await staking.pause();

      const ownerBefore = await mockDevio.balanceOf(owner.address);
      await staking.emergencyWithdraw();
      const ownerAfter = await mockDevio.balanceOf(owner.address);
      expect(ownerAfter - ownerBefore).to.equal(amount);
    });

    it('should revert if balance is zero', async function () {
      await staking.pause();
      await expectRevert(staking.emergencyWithdraw());
    });

    it('should reject emergencyWithdraw from non-owner', async function () {
      await staking.connect(agent1).stake(ONE_DEVIO);
      await staking.pause();
      await expectRevert(staking.connect(agent1).emergencyWithdraw());
    });
  });
});
