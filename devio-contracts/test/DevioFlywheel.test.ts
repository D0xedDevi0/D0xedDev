import { expect } from 'chai';
import { ethers, networkHelpers, parseEther, ZeroAddress, ZeroHash, keccak256, toUtf8Bytes, id } from "./helpers/setup.js";

describe('DevioFlywheel', function () {
  let flywheel;
  let mockDevio, mockUsdc, mockRouter;
  let owner, addr1, addr2;

  const DEFAULT_BPS = 1000n; // 10%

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
    [owner, addr1, addr2] = await ethers.getSigners();

    // Deploy mock ERC20 tokens
    const MockERC20 = await ethers.getContractFactory('MockERC20');
    mockDevio = await MockERC20.deploy('Mock DEVIO', 'DEVIO', 18);
    await mockDevio.waitForDeployment();

    mockUsdc = await MockERC20.deploy('Mock USDC', 'USDC', 6);
    await mockUsdc.waitForDeployment();

    // Deploy mock Aerodrome router
    const MockAerodromeRouter = await ethers.getContractFactory('MockAerodromeRouter');
    mockRouter = await MockAerodromeRouter.deploy(await mockDevio.getAddress());
    await mockRouter.waitForDeployment();

    // Use addr1 as a placeholder factory address
    const aerodromeFactory = addr2.address;

    // Deploy DevioFlywheel
    const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
    flywheel = await DevioFlywheel.deploy(
      await mockDevio.getAddress(),
      await mockUsdc.getAddress(),
      await mockRouter.getAddress(),
      aerodromeFactory,
      DEFAULT_BPS
    );
    await flywheel.waitForDeployment();

    // Fund the mock router with DEVIO so it can "swap"
    const routerDevioSupply = parseEther('1000000');
    await mockDevio.mint(await mockRouter.getAddress(), routerDevioSupply);
  });

  // ── Deployment ─────────────────────────────────────────────────────

  describe('Deployment', function () {
    it('should set the deployer as owner', async function () {
      expect(await flywheel.owner()).to.equal(owner.address);
    });

    it('should store constructor addresses', async function () {
      expect(await flywheel.devio()).to.equal(await mockDevio.getAddress());
      expect(await flywheel.usdc()).to.equal(await mockUsdc.getAddress());
      expect(await flywheel.aerodromeRouter()).to.equal(await mockRouter.getAddress());
      expect(await flywheel.aerodromeFactory()).to.equal(addr2.address);
    });

    it('should initialise burnPercentageBps to constructor value', async function () {
      expect(await flywheel.burnPercentageBps()).to.equal(DEFAULT_BPS);
    });

    it('should initialise all stats to zero', async function () {
      expect(await flywheel.totalUsdcProcessed()).to.equal(0n);
      expect(await flywheel.totalDevioBurned()).to.equal(0n);
      expect(await flywheel.burnCount()).to.equal(0n);
      expect(await flywheel.lastBurnTimestamp()).to.equal(0n);
    });

    it('should start unpaused', async function () {
      expect(await flywheel.paused()).to.equal(false);
    });

    it('should revert if devio address is zero', async function () {
      const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
      await expectRevert(
        DevioFlywheel.deploy(
          ZeroAddress,
          await mockUsdc.getAddress(),
          await mockRouter.getAddress(),
          addr2.address,
          DEFAULT_BPS
        )
      );
    });

    it('should revert if usdc address is zero', async function () {
      const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
      await expectRevert(
        DevioFlywheel.deploy(
          await mockDevio.getAddress(),
          ZeroAddress,
          await mockRouter.getAddress(),
          addr2.address,
          DEFAULT_BPS
        )
      );
    });

    it('should revert if router address is zero', async function () {
      const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
      await expectRevert(
        DevioFlywheel.deploy(
          await mockDevio.getAddress(),
          await mockUsdc.getAddress(),
          ZeroAddress,
          addr2.address,
          DEFAULT_BPS
        )
      );
    });

    it('should revert if factory address is zero', async function () {
      const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
      await expectRevert(
        DevioFlywheel.deploy(
          await mockDevio.getAddress(),
          await mockUsdc.getAddress(),
          await mockRouter.getAddress(),
          ZeroAddress,
          DEFAULT_BPS
        )
      );
    });

    it('should revert if burnPercentageBps is 0', async function () {
      const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
      await expectRevert(
        DevioFlywheel.deploy(
          await mockDevio.getAddress(),
          await mockUsdc.getAddress(),
          await mockRouter.getAddress(),
          addr2.address,
          0n
        )
      );
    });

    it('should revert if burnPercentageBps exceeds MAX_BPS', async function () {
      const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
      await expectRevert(
        DevioFlywheel.deploy(
          await mockDevio.getAddress(),
          await mockUsdc.getAddress(),
          await mockRouter.getAddress(),
          addr2.address,
          10001n
        )
      );
    });
  });

  // ── setBurnPercentage ──────────────────────────────────────────────

  describe('setBurnPercentage', function () {
    it('should update burnPercentageBps', async function () {
      await flywheel.setBurnPercentage(500n);
      expect(await flywheel.burnPercentageBps()).to.equal(500n);
    });

    it('should emit BurnPercentageUpdated event', async function () {
      const tx = await flywheel.setBurnPercentage(500n);
      const events = await getEvents(tx, flywheel, 'BurnPercentageUpdated');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(DEFAULT_BPS);
      expect(events[0].args[1]).to.equal(500n);
    });

    it('should revert if bps is 0', async function () {
      await expectRevert(flywheel.setBurnPercentage(0n));
    });

    it('should revert if bps exceeds MAX_BPS (10000)', async function () {
      await expectRevert(flywheel.setBurnPercentage(10001n));
    });

    it('should allow setting bps to exactly MAX_BPS (10000)', async function () {
      await flywheel.setBurnPercentage(10000n);
      expect(await flywheel.burnPercentageBps()).to.equal(10000n);
    });

    it('should reject setBurnPercentage from non-owner', async function () {
      await expectRevert(flywheel.connect(addr1).setBurnPercentage(500n));
    });
  });

  // ── Pause / Unpause ────────────────────────────────────────────────

  describe('Pause / Unpause', function () {
    it('should allow owner to pause', async function () {
      await flywheel.pause();
      expect(await flywheel.paused()).to.equal(true);
    });

    it('should allow owner to unpause', async function () {
      await flywheel.pause();
      await flywheel.unpause();
      expect(await flywheel.paused()).to.equal(false);
    });

    it('should reject pause() from non-owner', async function () {
      await expectRevert(flywheel.connect(addr1).pause());
    });

    it('should reject unpause() from non-owner', async function () {
      await flywheel.pause();
      await expectRevert(flywheel.connect(addr1).unpause());
    });
  });

  // ── processBurn ────────────────────────────────────────────────────

  describe('processBurn', function () {
    const usdcAmount = 1_000_000n; // 1 USDC (6 decimals)

    beforeEach(async function () {
      // Mint USDC to addr1 and approve flywheel to spend it
      await mockUsdc.mint(addr1.address, usdcAmount * 10n);
      await mockUsdc.connect(addr1).approve(await flywheel.getAddress(), usdcAmount * 10n);
    });

    it('should revert when paused', async function () {
      await flywheel.pause();
      await expectRevert(flywheel.connect(addr1).processBurn(addr1.address, usdcAmount));
    });

    it('should revert on zero usdcAmount', async function () {
      await expectRevert(flywheel.connect(addr1).processBurn(addr1.address, 0n));
    });

    it('should increment burnCount after a successful burn', async function () {
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      expect(await flywheel.burnCount()).to.equal(1n);
    });

    it('should increase totalUsdcProcessed by the burn share', async function () {
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      const burnUsdc = (usdcAmount * DEFAULT_BPS) / 10000n;
      expect(await flywheel.totalUsdcProcessed()).to.equal(burnUsdc);
    });

    it('should increase totalDevioBurned after a burn', async function () {
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      expect(await flywheel.totalDevioBurned()).to.be.gt(0n);
    });

    it('should send DEVIO to the burn address (0xdead)', async function () {
      const burnAddress = '0x000000000000000000000000000000000000dEaD';
      const before = await mockDevio.balanceOf(burnAddress);
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      const after = await mockDevio.balanceOf(burnAddress);
      expect(after).to.be.gt(before);
    });

    it('should update lastBurnTimestamp', async function () {
      const before = await flywheel.lastBurnTimestamp();
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      const after = await flywheel.lastBurnTimestamp();
      expect(after).to.be.gt(before);
    });

    it('should emit FlywheelBurn event with correct args', async function () {
      const tx = await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      const events = await getEvents(tx, flywheel, 'FlywheelBurn');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(addr1.address);  // payer
      const burnUsdc = (usdcAmount * DEFAULT_BPS) / 10000n;
      expect(events[0].args[1]).to.equal(burnUsdc);        // usdcAmount
      expect(events[0].args[2]).to.be.gt(0n);              // devioBurned
    });

    it('should accumulate stats over multiple burns', async function () {
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      expect(await flywheel.burnCount()).to.equal(2n);
      const burnUsdc = (usdcAmount * DEFAULT_BPS) / 10000n;
      expect(await flywheel.totalUsdcProcessed()).to.equal(burnUsdc * 2n);
    });

    it('should work again after unpause', async function () {
      await flywheel.pause();
      await flywheel.unpause();
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      expect(await flywheel.burnCount()).to.equal(1n);
    });

    it('should pull USDC from caller (not payer)', async function () {
      // addr1 is the caller, addr2 is the payer — USDC comes from addr1
      const balBefore = await mockUsdc.balanceOf(addr1.address);
      await flywheel.connect(addr1).processBurn(addr2.address, usdcAmount);
      const balAfter = await mockUsdc.balanceOf(addr1.address);
      const burnUsdc = (usdcAmount * DEFAULT_BPS) / 10000n;
      expect(balBefore - balAfter).to.equal(burnUsdc);
    });
  });

  // ── withdrawEmergency ──────────────────────────────────────────────

  describe('withdrawEmergency', function () {
    it('should revert when not paused', async function () {
      await mockUsdc.mint(await flywheel.getAddress(), 1000n);
      await expectRevert(
        flywheel.withdrawEmergency(await mockUsdc.getAddress(), 100n)
      );
    });

    it('should allow owner to withdraw when paused', async function () {
      const amount = 1_000_000n;
      await mockUsdc.mint(await flywheel.getAddress(), amount);
      await flywheel.pause();

      const ownerBefore = await mockUsdc.balanceOf(owner.address);
      await flywheel.withdrawEmergency(await mockUsdc.getAddress(), amount);
      const ownerAfter = await mockUsdc.balanceOf(owner.address);
      expect(ownerAfter - ownerBefore).to.equal(amount);
    });

    it('should withdraw full balance when amount is 0', async function () {
      const amount = 2_000_000n;
      await mockUsdc.mint(await flywheel.getAddress(), amount);
      await flywheel.pause();

      const ownerBefore = await mockUsdc.balanceOf(owner.address);
      await flywheel.withdrawEmergency(await mockUsdc.getAddress(), 0n);
      const ownerAfter = await mockUsdc.balanceOf(owner.address);
      expect(ownerAfter - ownerBefore).to.equal(amount);
    });

    it('should reject withdrawEmergency from non-owner', async function () {
      await mockUsdc.mint(await flywheel.getAddress(), 1000n);
      await flywheel.pause();
      await expectRevert(
        flywheel.connect(addr1).withdrawEmergency(await mockUsdc.getAddress(), 100n)
      );
    });

    it('should revert if balance is zero (amount=0)', async function () {
      await flywheel.pause();
      await expectRevert(
        flywheel.withdrawEmergency(await mockUsdc.getAddress(), 0n)
      );
    });
  });

  // ── getStats ───────────────────────────────────────────────────────

  describe('getStats()', function () {
    it('should return zeroed stats before any burns', async function () {
      const [usdcProcessed, devioBurned, count, bps, lastTs] = await flywheel.getStats();
      expect(usdcProcessed).to.equal(0n);
      expect(devioBurned).to.equal(0n);
      expect(count).to.equal(0n);
      expect(bps).to.equal(DEFAULT_BPS);
      expect(lastTs).to.equal(0n);
    });

    it('should return correct cumulative values after burns', async function () {
      const usdcAmount = 1_000_000n;
      await mockUsdc.mint(addr1.address, usdcAmount * 5n);
      await mockUsdc.connect(addr1).approve(await flywheel.getAddress(), usdcAmount * 5n);

      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);
      await flywheel.connect(addr1).processBurn(addr1.address, usdcAmount);

      const [usdcProcessed, devioBurned, count, bps, lastTs] = await flywheel.getStats();
      const burnUsdc = (usdcAmount * DEFAULT_BPS) / 10000n;
      expect(usdcProcessed).to.equal(burnUsdc * 2n);
      expect(devioBurned).to.be.gt(0n);
      expect(count).to.equal(2n);
      expect(bps).to.equal(DEFAULT_BPS);
      expect(lastTs).to.be.gt(0n);
    });

    it('should reflect updated bps after setBurnPercentage', async function () {
      await flywheel.setBurnPercentage(500n);
      const [, , , bps] = await flywheel.getStats();
      expect(bps).to.equal(500n);
    });
  });
});
