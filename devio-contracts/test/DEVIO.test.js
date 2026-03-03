import { expect } from 'chai';
import hre from 'hardhat';

describe('DEVIO Token', function () {
  let devio;
  let owner, addr1, addr2;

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
    [owner, addr1, addr2] = await hre.ethers.getSigners();
    const DEVIO = await hre.ethers.getContractFactory('DEVIO');
    devio = await DEVIO.deploy(owner.address);
    await devio.waitForDeployment();
  });

  // ── Deploy ──────────────────────────────────────────────────────────

  describe('Deployment', function () {
    it('should deploy with correct name and symbol', async function () {
      expect(await devio.name()).to.equal("D0xedDev's DEVIO Token");
      expect(await devio.symbol()).to.equal('DEVIO');
    });

    it('should mint the full 1B supply to the owner', async function () {
      const supply = await devio.TOTAL_SUPPLY();
      expect(await devio.totalSupply()).to.equal(supply);
      expect(await devio.balanceOf(owner.address)).to.equal(supply);
    });

    it('should set the deployer as owner', async function () {
      expect(await devio.owner()).to.equal(owner.address);
    });

    it('should start unpaused', async function () {
      expect(await devio.paused()).to.equal(false);
    });
  });

  // ── Transfers ───────────────────────────────────────────────────────

  describe('Transfers', function () {
    it('should transfer tokens between accounts', async function () {
      const amount = hre.ethers.parseEther('1000');
      await devio.transfer(addr1.address, amount);
      expect(await devio.balanceOf(addr1.address)).to.equal(amount);
    });

    it('should reject transfers to the zero address', async function () {
      await expectRevert(devio.transfer(hre.ethers.ZeroAddress, hre.ethers.parseEther('100')));
    });
  });

  // ── Pause / Unpause ─────────────────────────────────────────────────

  describe('Pause', function () {
    it('should allow the owner to pause and unpause', async function () {
      await devio.pause();
      expect(await devio.paused()).to.equal(true);
      await devio.unpause();
      expect(await devio.paused()).to.equal(false);
    });

    it('should block transfers while paused', async function () {
      await devio.pause();
      await expectRevert(devio.transfer(addr1.address, hre.ethers.parseEther('100')));
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(devio.connect(addr1).pause());
    });

    it('should reject unpause() from non-owner', async function () {
      await devio.pause();
      await expectRevert(devio.connect(addr1).unpause());
    });
  });

  // ── Events ──────────────────────────────────────────────────────────

  describe('Events', function () {
    it('should emit TokensPaused when paused', async function () {
      const tx = await devio.pause();
      const events = await getEvents(tx, devio, 'TokensPaused');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(owner.address);
    });

    it('should emit TokensUnpaused when unpaused', async function () {
      await devio.pause();
      const tx = await devio.unpause();
      const events = await getEvents(tx, devio, 'TokensUnpaused');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(owner.address);
    });

    it('should emit VestingUpdated when a vesting schedule is created', async function () {
      const amount = hre.ethers.parseEther('1000');
      const tx = await devio.createVestingSchedule(addr1.address, amount, 3, 12);
      const events = await getEvents(tx, devio, 'VestingUpdated');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(addr1.address);
      expect(events[0].args[1]).to.equal(amount);
    });

    it('should emit VestingScheduleCreated when a vesting schedule is created', async function () {
      const amount = hre.ethers.parseEther('1000');
      const tx = await devio.createVestingSchedule(addr1.address, amount, 1, 12);
      const events = await getEvents(tx, devio, 'VestingScheduleCreated');
      expect(events.length).to.equal(1);
    });
  });

  // ── Vesting ─────────────────────────────────────────────────────────

  describe('Vesting', function () {
    it('should create a vesting schedule and lock tokens in the contract', async function () {
      const amount = hre.ethers.parseEther('10000');
      await devio.createVestingSchedule(addr1.address, amount, 0, 12);
      expect(await devio.balanceOf(await devio.getAddress())).to.equal(amount);
    });

    it('should reject creating a vesting schedule for the zero address', async function () {
      await expectRevert(
        devio.createVestingSchedule(hre.ethers.ZeroAddress, hre.ethers.parseEther('100'), 0, 12)
      );
    });

    it('should reject duplicate vesting schedule for the same beneficiary', async function () {
      const amount = hre.ethers.parseEther('1000');
      await devio.createVestingSchedule(addr1.address, amount, 0, 12);
      await expectRevert(devio.createVestingSchedule(addr1.address, amount, 0, 12));
    });

    it('should allow releasing vested tokens after no-cliff vesting starts', async function () {
      const amount = hre.ethers.parseEther('12000');
      await devio.createVestingSchedule(addr1.address, amount, 0, 12);
      await hre.network.provider.send('evm_increaseTime', [6 * 30 * 24 * 3600]);
      await hre.network.provider.send('evm_mine');
      const releasable = await devio.getReleasableAmount(addr1.address);
      expect(releasable).to.be.gt(0n);
    });
  });

  // ── Emergency Withdraw ──────────────────────────────────────────────

  describe('emergencyWithdraw', function () {
    it('should reject withdrawing the DEVIO token itself', async function () {
      await expectRevert(devio.emergencyWithdraw(await devio.getAddress(), hre.ethers.parseEther('1')));
    });

    it('should reject withdrawing from a non-owner account', async function () {
      const Mock = await hre.ethers.getContractFactory('DEVIO');
      const mock = await Mock.deploy(owner.address);
      await mock.waitForDeployment();
      await mock.transfer(await devio.getAddress(), hre.ethers.parseEther('10'));
      await expectRevert(
        devio.connect(addr1).emergencyWithdraw(await mock.getAddress(), hre.ethers.parseEther('1'))
      );
    });

    it('should allow owner to recover non-DEVIO tokens sent to the contract', async function () {
      const Mock = await hre.ethers.getContractFactory('DEVIO');
      const mock = await Mock.deploy(owner.address);
      await mock.waitForDeployment();
      const contractAddr = await devio.getAddress();
      const sendAmount = hre.ethers.parseEther('100');
      await mock.transfer(contractAddr, sendAmount);

      const tx = await devio.emergencyWithdraw(await mock.getAddress(), sendAmount);
      const events = await getEvents(tx, devio, 'EmergencyWithdraw');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(await mock.getAddress());
      expect(events[0].args[1]).to.equal(owner.address);
      expect(events[0].args[2]).to.equal(sendAmount);
    });
  });

  // ── Owner-only functions ────────────────────────────────────────────

  describe('Access control', function () {
    it('should reject createVestingSchedule from non-owner', async function () {
      await expectRevert(
        devio.connect(addr1).createVestingSchedule(addr2.address, hre.ethers.parseEther('100'), 0, 12)
      );
    });

    it('should reject emergencyWithdraw from non-owner', async function () {
      const Mock = await hre.ethers.getContractFactory('DEVIO');
      const mock = await Mock.deploy(owner.address);
      await mock.waitForDeployment();
      await expectRevert(devio.connect(addr1).emergencyWithdraw(await mock.getAddress(), 1n));
    });
  });
});
