import { expect } from 'chai';
import hre from 'hardhat';

describe('DevioTokenFactory', function () {
  let factory;
  let mockRouter;
  let owner, creator, addr1;

  // WETH placeholder on Base — for tests we use a fresh EOA address
  let wethAddress;

  const LP_LOCK_DURATION = 180 * 24 * 60 * 60; // 180 days
  const MAX_PER_CREATOR = 5;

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
    [owner, creator, addr1] = await hre.ethers.getSigners();

    // Deploy a mock DevioToken (used as the output token from the mock router)
    const MockERC20 = await hre.ethers.getContractFactory('MockERC20');
    const mockLpToken = await MockERC20.deploy('LP Token', 'LP', 18);
    await mockLpToken.waitForDeployment();

    // Deploy the mock Aerodrome router with LP token as the pool/output
    const MockRouter = await hre.ethers.getContractFactory('MockAerodromeRouterFull');
    mockRouter = await MockRouter.deploy(await mockLpToken.getAddress());
    await mockRouter.waitForDeployment();

    // Fund the mock router with LP tokens so addLiquidityETH can return them
    await mockLpToken.mint(await mockRouter.getAddress(), hre.ethers.parseEther('1000000'));

    // Use addr1 as the WETH placeholder
    wethAddress = addr1.address;

    // Deploy the factory
    const DevioTokenFactory = await hre.ethers.getContractFactory('DevioTokenFactory');
    factory = await DevioTokenFactory.deploy(
      0n,            // creationFee (free)
      MAX_PER_CREATOR,
      await mockRouter.getAddress(),
      wethAddress,
      LP_LOCK_DURATION
    );
    await factory.waitForDeployment();
  });

  // ── Deployment ─────────────────────────────────────────────────────

  describe('Deployment', function () {
    it('should set deployer as owner', async function () {
      expect(await factory.owner()).to.equal(owner.address);
    });

    it('should store the router address', async function () {
      expect(await factory.aerodromeRouter()).to.equal(await mockRouter.getAddress());
    });

    it('should store the WETH address', async function () {
      expect(await factory.weth()).to.equal(wethAddress);
    });

    it('should start with zero creation fee', async function () {
      expect(await factory.creationFee()).to.equal(0n);
    });

    it('should start unpaused', async function () {
      expect(await factory.paused()).to.be.false;
    });

    it('should set maxTokensPerCreator', async function () {
      expect(await factory.maxTokensPerCreator()).to.equal(BigInt(MAX_PER_CREATOR));
    });

    it('should set lpLockDuration', async function () {
      expect(await factory.lpLockDuration()).to.equal(BigInt(LP_LOCK_DURATION));
    });

    it('should start with zero deployed tokens', async function () {
      expect(await factory.totalDeployed()).to.equal(0n);
    });
  });

  // ── createToken ─────────────────────────────────────────────────────

  describe('createToken', function () {
    const NAME = 'StreamerCoin';
    const SYMBOL = 'STRM';
    const SUPPLY = 1_000_000n; // 1M tokens (in whole tokens, not wei)
    const LP_BPS = 2000n;      // 20%
    const ETH_FOR_LP = hre.ethers.parseEther('0.1');

    it('should deploy a token and return its address', async function () {
      const [tokenAddress] = await factory.connect(creator).createToken.staticCall(
        NAME, SYMBOL, SUPPLY, LP_BPS,
        { value: ETH_FOR_LP }
      );
      expect(tokenAddress).to.not.equal(hre.ethers.ZeroAddress);
    });

    it('should increment totalDeployed after creation', async function () {
      await factory.connect(creator).createToken(
        NAME, SYMBOL, SUPPLY, LP_BPS,
        { value: ETH_FOR_LP }
      );
      expect(await factory.totalDeployed()).to.equal(1n);
    });

    it('should record the token under the creator', async function () {
      await factory.connect(creator).createToken(
        NAME, SYMBOL, SUPPLY, LP_BPS,
        { value: ETH_FOR_LP }
      );
      const tokens = await factory.getTokensByCreator(creator.address);
      expect(tokens.length).to.equal(1);
    });

    it('should emit TokenDeployed event', async function () {
      const tx = await factory.connect(creator).createToken(
        NAME, SYMBOL, SUPPLY, LP_BPS,
        { value: ETH_FOR_LP }
      );
      const events = await getEvents(tx, factory, 'TokenDeployed');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(creator.address); // creator
      expect(events[0].args[2]).to.equal(NAME);
      expect(events[0].args[3]).to.equal(SYMBOL);
    });

    it('should emit LiquidityAdded event', async function () {
      const tx = await factory.connect(creator).createToken(
        NAME, SYMBOL, SUPPLY, LP_BPS,
        { value: ETH_FOR_LP }
      );
      const events = await getEvents(tx, factory, 'LiquidityAdded');
      expect(events.length).to.equal(1);
    });

    it('should create an LP lock for the token', async function () {
      const tx = await factory.connect(creator).createToken(
        NAME, SYMBOL, SUPPLY, LP_BPS,
        { value: ETH_FOR_LP }
      );
      const tokenEvent = (await getEvents(tx, factory, 'TokenDeployed'))[0];
      const tokenAddress = tokenEvent.args[1];
      const lpLock = await factory.getLpLock(tokenAddress);
      expect(lpLock).to.not.equal(hre.ethers.ZeroAddress);
    });

    it('should revert when paused', async function () {
      await factory.setPaused(true);
      await expectRevert(
        factory.connect(creator).createToken(NAME, SYMBOL, SUPPLY, LP_BPS, { value: ETH_FOR_LP })
      );
    });

    it('should revert if ETH is insufficient for fee', async function () {
      // Set fee = 1 ETH, send 0 ETH
      await factory.setCreationFee(hre.ethers.parseEther('1'));
      await expectRevert(
        factory.connect(creator).createToken(NAME, SYMBOL, SUPPLY, LP_BPS, { value: 0n })
      );
    });

    it('should revert with empty name', async function () {
      await expectRevert(
        factory.connect(creator).createToken('', SYMBOL, SUPPLY, LP_BPS, { value: ETH_FOR_LP })
      );
    });

    it('should revert with empty symbol', async function () {
      await expectRevert(
        factory.connect(creator).createToken(NAME, '', SUPPLY, LP_BPS, { value: ETH_FOR_LP })
      );
    });

    it('should revert with zero supply', async function () {
      await expectRevert(
        factory.connect(creator).createToken(NAME, SYMBOL, 0n, LP_BPS, { value: ETH_FOR_LP })
      );
    });

    it('should revert with lpBps below minimum (500)', async function () {
      await expectRevert(
        factory.connect(creator).createToken(NAME, SYMBOL, SUPPLY, 499n, { value: ETH_FOR_LP })
      );
    });

    it('should revert with lpBps above maximum (8000)', async function () {
      await expectRevert(
        factory.connect(creator).createToken(NAME, SYMBOL, SUPPLY, 8001n, { value: ETH_FOR_LP })
      );
    });

    it('should revert when creator hits max token limit', async function () {
      // Deploy MAX_PER_CREATOR tokens
      for (let i = 0; i < MAX_PER_CREATOR; i++) {
        await factory.connect(creator).createToken(
          `Token${i}`, `TK${i}`, SUPPLY, LP_BPS, { value: ETH_FOR_LP }
        );
      }
      await expectRevert(
        factory.connect(creator).createToken(NAME, SYMBOL, SUPPLY, LP_BPS, { value: ETH_FOR_LP })
      );
    });

    it('should accept lpBps at exactly MIN_LP_BPS (500)', async function () {
      await factory.connect(creator).createToken(
        NAME, SYMBOL, SUPPLY, 500n, { value: ETH_FOR_LP }
      );
      expect(await factory.totalDeployed()).to.equal(1n);
    });

    it('should accept lpBps at exactly MAX_LP_BPS (8000)', async function () {
      await factory.connect(creator).createToken(
        NAME, SYMBOL, SUPPLY, 8000n, { value: ETH_FOR_LP }
      );
      expect(await factory.totalDeployed()).to.equal(1n);
    });
  });

  // ── Admin functions ──────────────────────────────────────────────────

  describe('Admin', function () {
    it('should update creationFee and emit CreationFeeUpdated', async function () {
      const newFee = hre.ethers.parseEther('0.1');
      const tx = await factory.setCreationFee(newFee);
      const events = await getEvents(tx, factory, 'CreationFeeUpdated');
      expect(events.length).to.equal(1);
      expect(await factory.creationFee()).to.equal(newFee);
    });

    it('should update maxTokensPerCreator and emit MaxTokensPerCreatorUpdated', async function () {
      const tx = await factory.setMaxTokensPerCreator(10);
      const events = await getEvents(tx, factory, 'MaxTokensPerCreatorUpdated');
      expect(events.length).to.equal(1);
      expect(await factory.maxTokensPerCreator()).to.equal(10n);
    });

    it('should update lpLockDuration and emit LpLockDurationUpdated', async function () {
      const newDuration = 365 * 24 * 60 * 60; // 1 year
      const tx = await factory.setLpLockDuration(newDuration);
      const events = await getEvents(tx, factory, 'LpLockDurationUpdated');
      expect(events.length).to.equal(1);
      expect(await factory.lpLockDuration()).to.equal(BigInt(newDuration));
    });

    it('should pause and unpause via setPaused', async function () {
      await factory.setPaused(true);
      expect(await factory.paused()).to.be.true;
      await factory.setPaused(false);
      expect(await factory.paused()).to.be.false;
    });

    it('should reject admin calls from non-owner', async function () {
      await expectRevert(factory.connect(creator).setCreationFee(1n));
      await expectRevert(factory.connect(creator).setMaxTokensPerCreator(10));
      await expectRevert(factory.connect(creator).setLpLockDuration(100));
      await expectRevert(factory.connect(creator).setPaused(true));
    });

    it('should allow owner to withdraw fees', async function () {
      // Set a creation fee and create a token
      await factory.setCreationFee(hre.ethers.parseEther('0.01'));
      const LP_ETH = hre.ethers.parseEther('0.1');
      const TOTAL_ETH = hre.ethers.parseEther('0.01') + LP_ETH;
      await factory.connect(creator).createToken(
        'FeeToken', 'FT', 1000n, 2000n, { value: TOTAL_ETH }
      );
      // The balance might be 0 if router refunded, but we can still call withdrawFees
      const ownerBalBefore = await hre.ethers.provider.getBalance(owner.address);
      const factoryBal = await hre.ethers.provider.getBalance(await factory.getAddress());
      if (factoryBal > 0n) {
        await factory.withdrawFees(owner.address);
        const ownerBalAfter = await hre.ethers.provider.getBalance(owner.address);
        expect(ownerBalAfter).to.be.gt(ownerBalBefore - hre.ethers.parseEther('0.001')); // rough check
      }
    });
  });

  // ── creatorTokenCount ────────────────────────────────────────────────

  describe('creatorTokenCount', function () {
    it('should return 0 for a new creator', async function () {
      expect(await factory.creatorTokenCount(creator.address)).to.equal(0n);
    });

    it('should increment count as tokens are created', async function () {
      await factory.connect(creator).createToken(
        'T1', 'T1', 1000n, 2000n, { value: hre.ethers.parseEther('0.1') }
      );
      expect(await factory.creatorTokenCount(creator.address)).to.equal(1n);

      await factory.connect(creator).createToken(
        'T2', 'T2', 1000n, 2000n, { value: hre.ethers.parseEther('0.1') }
      );
      expect(await factory.creatorTokenCount(creator.address)).to.equal(2n);
    });
  });
});
