/**
 * @file Security.test.js
 * @description Cross-contract security tests: reentrancy, access control,
 *              pause/unpause, and emergency shutdown flows.
 */
import { expect } from 'chai';
import hre from 'hardhat';
import { expectRevert } from './helpers/setup.js';

describe('Security', function () {
  let owner, attacker, addr1, addr2;

  beforeEach(async function () {
    [owner, attacker, addr1, addr2] = await hre.ethers.getSigners();
  });

  // ── DevioMultisigVault ─────────────────────────────────────────────

  describe('DevioMultisigVault — access control', function () {
    let vault;

    beforeEach(async function () {
      const DevioMultisigVault = await hre.ethers.getContractFactory('DevioMultisigVault');
      vault = await DevioMultisigVault.deploy([owner.address, addr1.address], 2);
      await vault.waitForDeployment();
    });

    it('should reject submitTransaction from non-signer', async function () {
      await expectRevert(vault.connect(attacker).submitTransaction(addr2.address, 0n, '0x'));
    });

    it('should reject approve from non-signer', async function () {
      await vault.connect(owner).submitTransaction(addr2.address, 0n, '0x');
      await expectRevert(vault.connect(attacker).approve(0));
    });

    it('should reject execute from non-signer', async function () {
      await vault.connect(owner).submitTransaction(addr2.address, 0n, '0x');
      await vault.connect(owner).approve(0);
      await vault.connect(addr1).approve(0);
      await expectRevert(vault.connect(attacker).execute(0));
    });

    it('should prevent double execution (reentrancy/replay protection)', async function () {
      await owner.sendTransaction({ to: await vault.getAddress(), value: hre.ethers.parseEther('2') });
      await vault.connect(owner).submitTransaction(addr2.address, hre.ethers.parseEther('1'), '0x');
      await vault.connect(owner).approve(0);
      await vault.connect(addr1).approve(0);
      await vault.connect(owner).execute(0);
      await expectRevert(vault.connect(owner).execute(0));
    });
  });

  // ── DevioFlywheel — access control and pause ───────────────────────

  describe('DevioFlywheel — access control and pause', function () {
    let flywheel, mockDevio, mockUsdc;

    beforeEach(async function () {
      const MockERC20 = await hre.ethers.getContractFactory('MockERC20');
      mockDevio = await MockERC20.deploy('Mock DEVIO', 'DEVIO', 18);
      mockUsdc  = await MockERC20.deploy('Mock USDC',  'USDC',  6);
      await mockDevio.waitForDeployment();
      await mockUsdc.waitForDeployment();

      const MockRouter = await hre.ethers.getContractFactory('MockAerodromeRouter');
      const mockRouter = await MockRouter.deploy(await mockDevio.getAddress());
      await mockRouter.waitForDeployment();
      await mockDevio.mint(await mockRouter.getAddress(), hre.ethers.parseEther('1000000'));

      const DevioFlywheel = await hre.ethers.getContractFactory('DevioFlywheel');
      flywheel = await DevioFlywheel.deploy(
        await mockDevio.getAddress(),
        await mockUsdc.getAddress(),
        await mockRouter.getAddress(),
        addr2.address,
        1000n
      );
      await flywheel.waitForDeployment();
    });

    it('should reject setBurnPercentage from non-owner', async function () {
      await expectRevert(flywheel.connect(attacker).setBurnPercentage(500n));
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(flywheel.connect(attacker).pause());
    });

    it('should reject unpause() from non-owner', async function () {
      await flywheel.pause();
      await expectRevert(flywheel.connect(attacker).unpause());
    });

    it('should block processBurn when paused', async function () {
      await flywheel.pause();
      await expectRevert(flywheel.connect(addr1).processBurn(addr1.address, 1_000_000n));
    });

    it('should block withdrawEmergency when not paused', async function () {
      await mockUsdc.mint(await flywheel.getAddress(), 1_000_000n);
      await expectRevert(flywheel.withdrawEmergency(await mockUsdc.getAddress(), 100n));
    });
  });

  // ── DEVIO — access control and pause ──────────────────────────────

  describe('DEVIO — access control and pause', function () {
    let devio;

    beforeEach(async function () {
      const DEVIO = await hre.ethers.getContractFactory('DEVIO');
      devio = await DEVIO.deploy(owner.address);
      await devio.waitForDeployment();
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(devio.connect(attacker).pause());
    });

    it('should reject unpause() from non-owner', async function () {
      await devio.pause();
      await expectRevert(devio.connect(attacker).unpause());
    });

    it('should block transfers when paused', async function () {
      await devio.pause();
      await expectRevert(devio.transfer(addr1.address, hre.ethers.parseEther('1')));
    });

    it('should reject createVestingSchedule from non-owner', async function () {
      await expectRevert(
        devio.connect(attacker).createVestingSchedule(addr1.address, 100n, 0, 12)
      );
    });

    it('should reject emergencyWithdraw from non-owner', async function () {
      const MockERC20 = await hre.ethers.getContractFactory('MockERC20');
      const token = await MockERC20.deploy('T', 'T', 18);
      await token.waitForDeployment();
      await expectRevert(devio.connect(attacker).emergencyWithdraw(await token.getAddress(), 1n));
    });
  });

  // ── DevioStaking — access control and pause ────────────────────────

  describe('DevioStaking — access control and pause', function () {
    let staking, mockDevio;

    beforeEach(async function () {
      const MockERC20 = await hre.ethers.getContractFactory('MockERC20');
      mockDevio = await MockERC20.deploy('Mock DEVIO', 'DEVIO', 18);
      await mockDevio.waitForDeployment();

      const DevioStaking = await hre.ethers.getContractFactory('DevioStaking');
      staking = await DevioStaking.deploy(await mockDevio.getAddress());
      await staking.waitForDeployment();
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(staking.connect(attacker).pause());
    });

    it('should reject unpause() from non-owner', async function () {
      await staking.pause();
      await expectRevert(staking.connect(attacker).unpause());
    });

    it('should block stake() when paused', async function () {
      await staking.pause();
      await expectRevert(staking.connect(addr1).stake(hre.ethers.parseEther('100')));
    });

    it('should block startUnstake() when paused', async function () {
      // Stake first, then pause
      const amount = hre.ethers.parseEther('1000');
      await mockDevio.mint(addr1.address, amount);
      await mockDevio.connect(addr1).approve(await staking.getAddress(), amount);
      await staking.connect(addr1).stake(amount);
      await staking.pause();
      await expectRevert(staking.connect(addr1).startUnstake(amount));
    });

    it('should reject emergencyWithdraw from non-owner', async function () {
      await staking.pause();
      await expectRevert(staking.connect(attacker).emergencyWithdraw());
    });
  });

  // ── HandoffAnchor — access control and pause ───────────────────────

  describe('HandoffAnchor — access control and pause', function () {
    let anchor;

    beforeEach(async function () {
      const HandoffAnchor = await hre.ethers.getContractFactory('HandoffAnchor');
      anchor = await HandoffAnchor.deploy(owner.address);
      await anchor.waitForDeployment();
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(anchor.connect(attacker).pause());
    });

    it('should block anchorTask() when paused', async function () {
      await anchor.pause();
      await expectRevert(
        anchor.connect(attacker).anchorTask(
          hre.ethers.id('task1'),
          addr1.address,
          100n,
          'ipfs://test'
        )
      );
    });
  });

  // ── DevioEmergencyShutdown — guardian and owner access ────────────

  describe('DevioEmergencyShutdown — access control', function () {
    let shutdown;

    beforeEach(async function () {
      const DevioEmergencyShutdown = await hre.ethers.getContractFactory('DevioEmergencyShutdown');
      shutdown = await DevioEmergencyShutdown.deploy(addr1.address);
      await shutdown.waitForDeployment();
    });

    it('should allow the owner (auto-guardian) to trigger shutdown', async function () {
      await shutdown.triggerShutdown();
      expect(await shutdown.isShutdown()).to.be.true;
    });

    it('should reject triggerShutdown from non-guardian', async function () {
      await expectRevert(shutdown.connect(attacker).triggerShutdown());
    });

    it('should reject addGuardian from non-owner', async function () {
      await expectRevert(shutdown.connect(attacker).addGuardian(addr2.address));
    });

    it('should reject liftShutdown from non-owner', async function () {
      await shutdown.triggerShutdown();
      await expectRevert(shutdown.connect(attacker).liftShutdown());
    });

    it('should reject recoverFunds when not in shutdown', async function () {
      await owner.sendTransaction({ to: await shutdown.getAddress(), value: hre.ethers.parseEther('1') });
      await expectRevert(shutdown.recoverFunds());
    });

    it('should allow owner to recover funds during shutdown', async function () {
      await owner.sendTransaction({ to: await shutdown.getAddress(), value: hre.ethers.parseEther('1') });
      await shutdown.triggerShutdown();
      const balBefore = await hre.ethers.provider.getBalance(addr1.address);
      await shutdown.recoverFunds();
      const balAfter = await hre.ethers.provider.getBalance(addr1.address);
      expect(balAfter).to.be.gt(balBefore);
    });
  });

  // ── DevioRiskManager — caller restriction ─────────────────────────

  describe('DevioRiskManager — caller restriction', function () {
    let rm;

    beforeEach(async function () {
      const DevioRiskManager = await hre.ethers.getContractFactory('DevioRiskManager');
      rm = await DevioRiskManager.deploy(
        hre.ethers.parseEther('1000'),
        hre.ethers.parseEther('100')
      );
      await rm.waitForDeployment();
    });

    it('should reject checkAndRecord from non-authorized caller', async function () {
      await expectRevert(rm.connect(attacker).checkAndRecord(addr1.address, 100n));
    });

    it('should reject setDailyVolumeLimit from non-owner', async function () {
      await expectRevert(rm.connect(attacker).setDailyVolumeLimit(1n));
    });

    it('should reject setPerUserDailyLimit from non-owner', async function () {
      await expectRevert(rm.connect(attacker).setPerUserDailyLimit(1n));
    });

    it('should block checkAndRecord when emergency-paused', async function () {
      await rm.setAuthorizedCaller(owner.address, true);
      await rm.triggerEmergencyPause();
      await expectRevert(rm.checkAndRecord(addr1.address, 100n));
    });
  });

  // ── DevioExecutionGuard — caller and pause restrictions ───────────

  describe('DevioExecutionGuard — caller restriction', function () {
    let guard;

    beforeEach(async function () {
      const DevioExecutionGuard = await hre.ethers.getContractFactory('DevioExecutionGuard');
      guard = await DevioExecutionGuard.deploy(
        hre.ethers.parseEther('10'),
        0  // no cooldown
      );
      await guard.waitForDeployment();
    });

    it('should reject validate() from non-authorized caller', async function () {
      await expectRevert(guard.connect(attacker).validate(addr1.address, addr2.address, 1n));
    });

    it('should block validate() when paused', async function () {
      await guard.setPaused(true);
      await expectRevert(guard.validate(addr1.address, addr2.address, 1n));
    });

    it('should reject setMaxTransactionAmount from non-owner', async function () {
      await expectRevert(guard.connect(attacker).setMaxTransactionAmount(1n));
    });
  });

  // ── DevioTokenFactory — pause protection ──────────────────────────

  describe('DevioTokenFactory — pause protection', function () {
    let factory;

    beforeEach(async function () {
      const MockERC20 = await hre.ethers.getContractFactory('MockERC20');
      const lpToken = await MockERC20.deploy('LP', 'LP', 18);
      await lpToken.waitForDeployment();
      await lpToken.mint(addr1.address, hre.ethers.parseEther('1000000'));

      const MockRouter = await hre.ethers.getContractFactory('MockAerodromeRouterFull');
      const mockRouter = await MockRouter.deploy(await lpToken.getAddress());
      await mockRouter.waitForDeployment();
      await lpToken.mint(await mockRouter.getAddress(), hre.ethers.parseEther('1000000'));

      const DevioTokenFactory = await hre.ethers.getContractFactory('DevioTokenFactory');
      factory = await DevioTokenFactory.deploy(0n, 5, await mockRouter.getAddress(), addr2.address, 180 * 24 * 60 * 60);
      await factory.waitForDeployment();

      await factory.setPaused(true);
    });

    it('should block createToken when paused', async function () {
      await expectRevert(
        factory.connect(attacker).createToken(
          'Hack', 'HCK', 1000n, 2000n,
          { value: hre.ethers.parseEther('0.1') }
        )
      );
    });

    it('should reject setPaused from non-owner', async function () {
      await expectRevert(factory.connect(attacker).setPaused(false));
    });
  });
});
